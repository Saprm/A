import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bd, cerrarBd, conEmpresa, type Contexto } from '@/db/conexion'
import { asientos, lineasPrevias, usuarios } from '@/db/esquema'
import { esquemaContacto } from '@/modulos/contactos/esquema'
import { crearContacto } from '@/modulos/contactos/servicio'
import { hoy, sumarDias } from '@/modulos/dinero/fechas'
import { crearEmpresa } from '@/modulos/empresas/servicio'
import { esquemaPrevio, type EntradaPrevio } from '@/modulos/previos/esquema'
import { cambiarEstado, convertir, guardarPrevio, listarPrevios, obtenerPrevio, papeleraPrevio, terminarPrevio } from '@/modulos/previos/servicio'
import { situacionPrevio, type ClasePrevio } from '@/modulos/previos/tipos'
import { crearPropietario } from '@/modulos/usuarios/servicio'
import { esquemaBorrador } from '@/modulos/ventas/esquema'
import { dibujarPrevio } from '@/modulos/ventas/pdf'
import { duplicarFactura, emitirFactura, guardarBorrador, listarSeries, obtenerFactura, papeleraFactura } from '@/modulos/ventas/servicio'

const HOY = hoy(), AA = HOY.slice(2, 4)
let c: Contexto, series: Record<string, string>, cliente: string, otro: string
const contacto = (razonSocial: string, nif: string) => crearContacto(c, esquemaContacto.parse({ esCliente: 'on', tipo: 'autonomo', razonSocial, nif, direccion: 'Calle Menor 2', codigoPostal: '28014', municipio: 'Madrid', provincia: 'Madrid' }))
const linea = (concepto: string, cantidad: string, precio: string) => ({ productoId: null, tipo: 'producto' as const, concepto, cantidad, precio, descuento: '0', iva: 'iva21' })
const nuevo = async (clase: ClasePrevio, mas: Partial<EntradaPrevio> = {}, listo = true) => {
  const id = await guardarPrevio(c, null, esquemaPrevio.parse({ clase, contactoId: cliente, serieId: series[clase], fecha: HOY, fechaLimite: null, descuento: '0', preciosConIva: false, retencion: null, formaPago: 'transferencia', plazos: [{ dias: 30, pct: '100' }], notas: '', lineas: [linea('Silla', '10', '20'), linea('Mesa', '2', '100')], ...mas }))
  if (listo) await terminarPrevio(c, id)
  return id
}
const ver = async (id: string) => (await obtenerPrevio(c, id))!
const estado = async (id: string) => situacionPrevio(await ver(id), HOY)
/** Cambia las cantidades de un borrador salido de otro, como haría la pantalla. */
const cantidades = async (id: string, cuantas: string[]) => {
  const d = await ver(id)
  await guardarPrevio(c, id, esquemaPrevio.parse({ ...d, notas: d.notas ?? '', lineas: d.lineas.map((l, i) => ({ ...l, origenId: l.origenId ?? undefined, cantidad: cuantas[i]! })).filter((l) => l.cantidad !== '0') }))
}

beforeAll(async () => {
  const [p] = await bd().select().from(usuarios).where(eq(usuarios.esPropietario, true))
  const usuarioId = p?.id ?? await crearPropietario({ nombre: 'Eva', email: 'eva@prueba.es', clave: 'una clave larga' })
  const empresaId = await crearEmpresa({ usuarioId, origen: 'web' }, { tipo: 'sl', razonSocial: 'Previos SL', nombreComercial: null, nif: 'B12345674', direccion: 'Calle Mayor 1', codigoPostal: '28013', municipio: 'Madrid', provincia: 'Madrid', email: null, telefono: null })
  c = { usuarioId, empresaId, origen: 'web' }
  series = Object.fromEntries((await listarSeries(c)).map((s) => [s.clase, s.id]))
  cliente = await contacto('Bar Lola', '12345678Z')
  otro = await contacto('Otro Bar', '00000000T')
})
afterAll(cerrarBd)

describe('de presupuesto a factura con entrega parcial', () => {
  it('presupuesto, pedido, dos albaranes y una factura, sin perder ni repetir nada', async () => {
    const pre = await nuevo('presupuesto')
    expect(await ver(pre)).toMatchObject({ codigo: `P${AA}-0001`, estado: 'enviado', total: 48400n })
    const ped = await convertir(c, [pre], 'pedido')
    expect(ped.clase).toBe('pedido')
    expect(await estado(pre)).toBe('aceptado')
    await terminarPrevio(c, ped.id)
    const a1 = (await convertir(c, [ped.id], 'albaran')).id
    await cantidades(a1, ['4', '0'])
    expect(await estado(ped.id)).toBe('confirmado')
    await terminarPrevio(c, a1)
    expect(await estado(ped.id)).toBe('servido_parte')
    const a2 = (await convertir(c, [ped.id], 'albaran')).id
    expect((await ver(a2)).lineas.map((l) => [l.concepto, Number(l.cantidad)])).toEqual([['Silla', 6], ['Mesa', 2]])
    await expect(convertir(c, [ped.id], 'albaran')).rejects.toThrow('Ya no queda nada')
    await terminarPrevio(c, a2)
    expect(await estado(ped.id)).toBe('servido')
    expect(await estado(pre)).toBe('aceptado')

    const f = (await convertir(c, [a2, a1], 'factura')).id
    const borrador = (await obtenerFactura(c, f))!
    expect(borrador).toMatchObject({ total: 48400n, contactoId: cliente })
    expect(borrador.origenes.map((o) => o.codigo)).toEqual([`A${AA}-0001`, `A${AA}-0002`])
    expect(borrador.notas).toContain(`albarán A${AA}-0001`)
    // En borrador aún no está facturado, pero tampoco se puede facturar otra vez
    expect(await estado(a1)).toBe('entregado')
    await expect(convertir(c, [a1], 'factura')).rejects.toThrow('Ya no queda nada')
    await emitirFactura(c, f)
    expect([await estado(a1), await estado(a2), await estado(pre)]).toEqual(['facturado', 'facturado', 'facturado'])
    expect((await ver(ped.id)).facturado).toBe('todo')
    // Copiar la factura no la enlaza con los albaranes
    expect((await duplicarFactura(c, f)).lineas[0]).not.toHaveProperty('origenId')
  })

  it('se pueden saltar pasos, y facturar en parte', async () => {
    const pre = await nuevo('presupuesto')
    const f = (await convertir(c, [pre], 'factura')).id
    const b = (await obtenerFactura(c, f))!
    await guardarBorrador(c, f, esquemaBorrador.parse({ ...b, notas: '', lineas: [{ ...b.lineas[0]!, cantidad: '3', origenId: b.lineas[0]!.origenId! }] }))
    await emitirFactura(c, f)
    expect(await ver(pre)).toMatchObject({ tomado: 'parte', facturado: 'parte', estado: 'aceptado' })
    const g = (await obtenerFactura(c, (await convertir(c, [pre], 'factura')).id))!
    expect(g.lineas.map((l) => Number(l.cantidad))).toEqual([7, 2])
  })

  it('ninguno hace asientos ni registros', async () => {
    const antes = await conEmpresa(c, (tx) => tx.$count(asientos))
    const a = await nuevo('albaran')
    await convertir(c, [a], 'factura')
    expect(await conEmpresa(c, (tx) => tx.$count(asientos))).toBe(antes)
  })
})

describe('no se factura dos veces', () => {
  it('la papelera libera lo que llevaba, y no deja recuperarlo si ya se ha usado', async () => {
    const a = await nuevo('albaran')
    const f = (await convertir(c, [a], 'factura')).id
    await papeleraFactura(c, f, true)
    expect((await ver(a)).tomado).toBe('nada')
    const g = (await convertir(c, [a], 'factura')).id
    await expect(papeleraFactura(c, f, false)).rejects.toThrow('ya está en otro documento')
    await papeleraFactura(c, g, true)
    await papeleraFactura(c, f, false)
    expect((await ver(a)).tomado).toBe('todo')
  })

  it('dos personas a la vez: solo una factura', async () => {
    const a = await nuevo('albaran')
    const r = await Promise.allSettled([convertir(c, [a], 'factura'), convertir(c, [a], 'factura')])
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
  })

  it('la pantalla no puede inventarse el enlace', async () => {
    const a = await nuevo('albaran')
    const suya = (await ver(a)).lineas[0]!.id
    const f = await guardarBorrador(c, null, esquemaBorrador.parse({ contactoId: cliente, serieId: series.factura, fecha: HOY, fechaOperacion: null, descuento: '0', preciosConIva: false, retencion: null, formaPago: 'transferencia', plazos: [{ dias: 0, pct: '100' }], notas: '', lineas: [{ ...linea('Silla', '10', '20'), origenId: suya }] }))
    expect((await obtenerFactura(c, f))!.lineas[0]!.origenId).toBeNull()
    expect((await ver(a)).tomado).toBe('nada')
  })

  it('a través de una proforma también se cuenta', async () => {
    const pre = await nuevo('presupuesto')
    const pf = (await convertir(c, [pre], 'proforma')).id
    await terminarPrevio(c, pf)
    expect(await ver(pre)).toMatchObject({ tomado: 'nada', estado: 'enviado' })
    const f = (await convertir(c, [pf], 'factura')).id
    expect((await ver(pre)).tomado).toBe('todo')
    await expect(convertir(c, [pre], 'factura')).rejects.toThrow('Ya no queda nada')
    await emitirFactura(c, f)
    expect([await estado(pre), await estado(pf)]).toEqual(['facturado', 'facturado'])
  })
})

describe('juntar albaranes', () => {
  it('solo del mismo cliente, del mismo mes y con las mismas condiciones', async () => {
    const a = await nuevo('albaran'), b = await nuevo('albaran', { contactoId: otro }), d = await nuevo('albaran', { fecha: sumarDias(HOY, -40) }), e = await nuevo('albaran', { descuento: '5' })
    await expect(convertir(c, [a, b], 'factura')).rejects.toThrow('mismo cliente')
    await expect(convertir(c, [a, d], 'factura')).rejects.toThrow('mismo mes')
    await expect(convertir(c, [a, e], 'factura')).rejects.toThrow('distinto descuento')
    // La factura dice qué día se entregó
    expect(await obtenerFactura(c, (await convertir(c, [d], 'factura')).id)).toMatchObject({ fecha: HOY, fechaOperacion: sumarDias(HOY, -40) })
  })
})

describe('estados', () => {
  it('rechazar, reabrir, cancelar y caducar', async () => {
    const pre = await nuevo('presupuesto', { fecha: sumarDias(HOY, -40), fechaLimite: sumarDias(HOY, -10) })
    expect(await estado(pre)).toBe('caducado')
    expect((await listarPrevios(c, { clase: 'presupuesto', situacion: 'caducado' })).filas.map((x) => x.id)).toEqual([pre])
    await cambiarEstado(c, pre, 'rechazado')
    await expect(convertir(c, [pre], 'factura')).rejects.toThrow()
    await cambiarEstado(c, pre, 'borrador')
    const codigo = (await ver(pre)).codigo
    await terminarPrevio(c, pre)
    expect((await ver(pre)).codigo).toBe(codigo)
    const ped = (await convertir(c, [pre], 'pedido')).id
    await expect(cambiarEstado(c, pre, 'borrador')).rejects.toThrow('Ya has hecho otro documento')
    await terminarPrevio(c, ped)
    await cambiarEstado(c, ped, 'cancelado')
    expect((await ver(pre)).tomado).toBe('nada')
    // Con el presupuesto ya usado en otro sitio, el pedido no puede volver
    await convertir(c, [pre], 'factura')
    await expect(cambiarEstado(c, ped, 'confirmado')).rejects.toThrow()
  })

  it('reabrir suelta los borradores de la papelera', async () => {
    const a = await nuevo('albaran')
    const f = (await convertir(c, [a], 'factura')).id
    await papeleraFactura(c, f, true)
    await cambiarEstado(c, a, 'borrador')
    await cantidades(a, ['0', '2'])
    expect((await ver(a)).lineas).toHaveLength(1)
    await papeleraPrevio(c, a, true)
    await expect(papeleraPrevio(c, await nuevo('albaran'), true)).rejects.toThrow('ya no es un borrador')
  })

  it('sin cliente no se termina, y un albarán no puede ser futuro', async () => {
    await expect(terminarPrevio(c, await nuevo('presupuesto', { contactoId: null }, false))).rejects.toThrow('cliente')
    await expect(terminarPrevio(c, await nuevo('albaran', { fecha: sumarDias(HOY, 1) }, false))).rejects.toThrow('futura')
  })

  it('PDF, también sin precios', async () => {
    const a = await ver(await nuevo('albaran'))
    for (const b of [await dibujarPrevio(a), await dibujarPrevio(a, true), await dibujarPrevio(await ver(await nuevo('proforma')))]) expect(b.subarray(0, 5).toString()).toBe('%PDF-')
  })
})

it('las cuentas de lo servido no llenan el historial', async () => {
  const { rows: [r] } = await conEmpresa(c, (tx) => tx.execute<{ n: number }>(sql`select count(*)::int as n from historial where cambios ? 'tomado' and accion = 'cambiar'`))
  expect(r!.n).toBe(0)
  expect(await conEmpresa(c, (tx) => tx.$count(lineasPrevias))).toBeGreaterThan(0)
})
