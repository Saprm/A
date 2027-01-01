import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bd, cerrarBd, codigoError, conEmpresa, type Contexto } from '@/db/conexion'
import { documentosCompra, empleados, gastosRecurrentes, reembolsos, tramos, usuarios, type Rol } from '@/db/esquema'
import { esquemaGasto, type EntradaGasto } from '@/modulos/compras/esquema'
import { confirmarGasto, guardarGasto, listarGastos, obtenerGasto, papeleraGasto, reabrirGasto, resumenGastos } from '@/modulos/compras/servicio'
import { esquemaContacto } from '@/modulos/contactos/esquema'
import { crearContacto } from '@/modulos/contactos/servicio'
import { asientosDeDocumento, explicaciones, listarAsientos, mayor } from '@/modulos/contabilidad/servicio'
import { esquemaDesplazamiento, type EntradaDesplazamiento } from '@/modulos/desplazamientos/esquema'
import { guardarDesplazamiento } from '@/modulos/desplazamientos/servicio'
import { hoy, sumarDias, sumarMeses } from '@/modulos/dinero/fechas'
import { anularReembolso, devolver, guardarEmpleado, listarEmpleados, obtenerEmpleado } from '@/modulos/empleados/servicio'
import { crearEmpresa } from '@/modulos/empresas/servicio'
import { SinPermiso } from '@/modulos/permisos/calculo'
import { cuotaDesde } from '@/modulos/previos/tipos'
import { generarRecurrentes, listarRecurrentes, pausarRecurrente, quitarRecurrente, repetirGasto } from '@/modulos/recurrentes/servicio'
import { anadirMiembro, crearPropietario } from '@/modulos/usuarios/servicio'

const datos = (razonSocial: string, tipo: 'sl' | 'autonomo' = 'sl') => ({ tipo, razonSocial, nombreComercial: null, nif: tipo === 'sl' ? 'B12345674' : '12345678Z', direccion: 'Calle Mayor 1', codigoPostal: '28013', municipio: 'Madrid', provincia: 'Madrid', email: null, telefono: null })
const codigo = (p: Promise<unknown>) => p.then(() => 'sin error', codigoError)
const HOY = hoy(), AYER = sumarDias(HOY, -1)
let c: Contexto, otra: Contexto, casero: string, ana: string, n = 0

const gasto = (mas: Partial<EntradaGasto> = {}, ctx = c) => guardarGasto(ctx, null, esquemaGasto.parse({
  clase: 'factura', contactoId: casero, numero: `N-${++n}`, fecha: HOY, vence: HOY, regimen: 'nacional', conDatos: true, retencion: null, cuotaRetencion: '', total: '121', pagadoMedio: null, empleadoId: null, pagadoFecha: null, noDuplicado: true, notas: '',
  lineas: [{ concepto: 'Cosa', cuenta: '62900000', base: '100', iva: 'iva21', cuota: '21', deduciblePct: '100', etiquetas: '' }], ...mas,
} satisfies EntradaGasto))
const tramo = (mas: Partial<EntradaDesplazamiento['tramos'][number]> = {}) => ({ tipo: 'km' as const, fecha: AYER, lugar: 'Toledo', motivo: 'Visita', cantidad: '100', precio: '0,26', noche: false, extranjero: false, ...mas })
const viaje = (mas: Partial<EntradaDesplazamiento> = {}, ctx = c, id: string | null = null) => guardarDesplazamiento(ctx, id, esquemaDesplazamiento.parse({ empleadoId: ana, noDuplicado: true, notas: '', tramos: [tramo()], ...mas } satisfies EntradaDesplazamiento))
const apuntes = async (id: string) => (await asientosDeDocumento(c, id)).map((a) => [a.tipo, ...a.apuntes.map((x) => `${x.cuenta} ${x.debe ? 'D' : 'H'} ${x.debe || x.haber}`)])
const saldo = async (id = ana) => (await obtenerEmpleado(c, id))!.saldo
const conRol = async (rol: Rol, nombre: string = rol): Promise<Contexto> => {
  const email = `personas-${rol}@prueba.es`
  await anadirMiembro(c, { nombre, email, rol })
  return { usuarioId: (await bd().select().from(usuarios).where(eq(usuarios.email, email)))[0]!.id, empresaId: c.empresaId, origen: 'web' }
}

beforeAll(async () => {
  const [p] = await bd().select().from(usuarios).where(eq(usuarios.esPropietario, true))
  const usuarioId = p?.id ?? await crearPropietario({ nombre: 'Eva', email: 'eva@prueba.es', clave: 'una clave larga' })
  c = { usuarioId, empresaId: await crearEmpresa({ usuarioId, origen: 'web' }, datos('Personas SL')), origen: 'web' }
  otra = { usuarioId, empresaId: await crearEmpresa({ usuarioId, origen: 'web' }, datos('Otra autónoma', 'autonomo')), origen: 'web' }
  casero = await crearContacto(c, esquemaContacto.parse({ esProveedor: 'on', tipo: 'empresa', razonSocial: 'Casero SL', nif: 'B87654323', direccion: 'Calle Menor 2', codigoPostal: '28014', municipio: 'Madrid', provincia: 'Madrid' }))
  ana = await guardarEmpleado(c, null, { nombre: 'Ana Ruiz', tipo: 'empleado' })
})
afterAll(cerrarBd)

describe('lo que paga una persona de su bolsillo', () => {
  it('el proveedor queda pagado y la empresa se lo debe a ella, en la 465', async () => {
    const id = await gasto({ pagadoMedio: 'empleado', empleadoId: ana })
    await confirmarGasto(c, id)
    expect(await apuntes(id)).toEqual([['gasto', '62900000 D 10000', '47200000 D 2100', '41000001 H 12100'], ['pago', '41000001 D 12100', '46500001 H 12100']])
    expect((await obtenerGasto(c, id))!).toMatchObject({ pendiente: 0n, empleado: { nombre: 'Ana Ruiz' } })
    expect(await saldo()).toBe(12100n)
    const lista = await asientosDeDocumento(c, id), porque = (await explicaciones(c, lista)).get(lista[1]!.id)!
    expect(porque.que).toContain('Ana Ruiz')
    expect(porque.cuentas[1]!.texto).toContain('Ana Ruiz')
  })

  it('devolvérselo baja la deuda, no deja pasarse y se puede anular', async () => {
    await expect(devolver(c, ana, { fecha: HOY, importe: 12101n, medio: 'banco' })).rejects.toThrow('121,00')
    await expect(devolver(c, ana, { fecha: sumarDias(HOY, 1), importe: 100n, medio: 'banco' })).rejects.toThrow('futura')
    expect(await devolver(c, ana, { fecha: HOY, importe: 5000n, medio: 'caja' })).toEqual({ queda: 7100n })
    // Dos a la vez: solo cabe una
    const dos = await Promise.allSettled([1, 2].map(() => devolver(c, ana, { fecha: HOY, importe: 7100n, medio: 'banco' })))
    expect(dos.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected'])
    expect(await saldo()).toBe(0n)
    expect(await mayor(c, '46500001', {})).toMatchObject({ saldo: 0n })
    const { filas } = await listarAsientos(c, {}), suyo = filas.find((a) => a.tipo === 'reembolso')!
    expect(suyo.apuntes.map((x) => [x.cuenta, x.debe, x.haber])).toEqual([['46500001', 7100n, 0n], ['57200000', 0n, 7100n]])
    expect((await explicaciones(c, [suyo])).get(suyo.id)!.que).toContain('Ana Ruiz')
    const m = (await obtenerEmpleado(c, ana))!.movimientos.find((x) => x.que === 'reembolso' && x.importe === -7100n)!
    await anularReembolso(c, m.id)
    await expect(anularReembolso(c, m.id)).rejects.toThrow('ya estaba')
    expect(await saldo()).toBe(7100n)
    expect(await mayor(c, '46500001', {})).toMatchObject({ saldo: -7100n })
  })

  it('corregir el gasto deshace también lo que se le debía', async () => {
    const antes = await saldo(), id = await gasto({ pagadoMedio: 'empleado', empleadoId: ana })
    await confirmarGasto(c, id)
    expect(await saldo()).toBe(antes + 12100n)
    await reabrirGasto(c, id)
    expect(await saldo()).toBe(antes)
  })

  it('sin elegir a la persona no se confirma, y una de otra empresa no vale', async () => {
    const id = await gasto({ pagadoMedio: 'empleado' })
    expect((await obtenerGasto(c, id))!.faltas).toEqual(['empleado'])
    await expect(confirmarGasto(c, id)).rejects.toThrow('persona')
    const suya = await guardarEmpleado(otra, null, { nombre: 'Titular', tipo: 'titular' })
    await expect(gasto({ pagadoMedio: 'empleado', empleadoId: suya })).rejects.toThrow('ya no existe')
    expect(await obtenerEmpleado(c, suya)).toBeNull()
  })

  it('socio en la 551 y titular en la 550, cada uno solo en su tipo de empresa', async () => {
    await expect(guardarEmpleado(c, null, { nombre: 'X', tipo: 'titular' })).rejects.toThrow()
    await expect(guardarEmpleado(otra, null, { nombre: 'X', tipo: 'socio' })).rejects.toThrow()
    await expect(guardarEmpleado(c, null, { nombre: 'ana ruíz', tipo: 'empleado' })).rejects.toThrow('ese nombre')
    const socia = await guardarEmpleado(c, null, { nombre: 'Socia', tipo: 'socio' }), id = await gasto({ pagadoMedio: 'empleado', empleadoId: socia })
    await confirmarGasto(c, id)
    expect((await apuntes(id))[1]).toEqual(['pago', '41000001 D 12100', '55100001 H 12100'])
    await expect(guardarEmpleado(c, socia, { nombre: 'Socia', tipo: 'empleado' })).rejects.toThrow('movimientos')
    await guardarEmpleado(c, socia, { nombre: 'Socia Gómez', tipo: 'socio' })
  })
})

describe('kilometraje y dietas', () => {
  it('va a la 629 contra la persona, sin IVA ni proveedor, y no queda por pagar', async () => {
    const antes = await saldo()
    const id = await viaje({ tramos: [tramo(), tramo({ tipo: 'dieta', cantidad: '2', precio: '30', fecha: sumarDias(HOY, -5) })] })
    expect((await obtenerGasto(c, id))!).toMatchObject({ clase: 'desplazamiento', fecha: AYER, total: 8600n, faltas: [], codigo: null })
    expect(await apuntes(id)).toEqual([])
    await confirmarGasto(c, id)
    expect(await apuntes(id)).toEqual([['gasto', '62900000 D 8600', '46500001 H 8600']])
    expect((await obtenerGasto(c, id))!).toMatchObject({ pendiente: 0n, tramos: [{ exceso: 0n }, { exceso: 666n }] })
    expect(await saldo()).toBe(antes + 8600n)
    expect((await listarGastos(c, { situacion: 'en_cuenta' })).filas.map((x) => [x.id, x.proveedor])).toEqual([[id, 'Ana Ruiz']])
    expect((await listarGastos(c, { situacion: 'pagada' })).filas.some((x) => x.id === id)).toBe(false)
    expect((await resumenGastos(c)).proximos.some((x) => x.id === id)).toBe(false)
    const [a] = await asientosDeDocumento(c, id)
    expect((await explicaciones(c, [a!])).get(a!.id)!.que).toContain('Ana Ruiz')
    // Otro igual avisa
    const igual = await viaje({ noDuplicado: false, tramos: [tramo({ cantidad: '200' }), tramo({ cantidad: '131', precio: '0,2597' })] })
    expect((await obtenerGasto(c, igual))!.total).toBe(8602n)
    await viaje({ noDuplicado: false, tramos: [tramo({ precio: '0,86' })] }, c, igual)
    expect((await obtenerGasto(c, igual))!).toMatchObject({ faltas: ['duplicado'], tramos: [{ exceso: 6000n }] })
    await papeleraGasto(c, igual, true)
    await reabrirGasto(c, id)
    expect(await saldo()).toBe(antes)
    await confirmarGasto(c, id)
  })

  it('pide persona, día, lugar y motivo, y no admite fechas futuras ni medios días', async () => {
    expect((await obtenerGasto(c, await viaje({ empleadoId: null, tramos: [] })))!.faltas).toEqual(['empleado', 'tramos'])
    expect((await obtenerGasto(c, await viaje({ tramos: [tramo({ motivo: '' })] })))!.faltas).toEqual(['tramoDatos'])
    expect((await obtenerGasto(c, await viaje({ tramos: [tramo({ tipo: 'dieta', cantidad: '3', precio: '20' })] })))!.faltas).toEqual(['fechaFutura'])
    expect(() => viaje({ tramos: [tramo({ tipo: 'dieta', cantidad: '1,5' })] })).toThrow('cifra entera')
  })
})

describe('gastos que se repiten', () => {
  it('prepara en borrador los que tocan, copia el último corregido y respeta la pausa y el final', async () => {
    const inicio = sumarMeses(HOY, -3), id = await gasto({ fecha: inicio, vence: sumarDias(inicio, 5) })
    await expect(repetirGasto(c, id, { cadaMeses: 1, proxima: HOY, hasta: null })).rejects.toThrow('confirmado')
    await confirmarGasto(c, id)
    const primera = sumarMeses(HOY, -2), r = await repetirGasto(c, id, { cadaMeses: 1, proxima: primera, hasta: null })
    await expect(repetirGasto(c, id, { cadaMeses: 1, proxima: HOY, hasta: null })).rejects.toThrow('ya se repite')
    // Dos personas entran a la vez: no se duplican
    const hechos = await Promise.all([generarRecurrentes(c), generarRecurrentes(c)]), fechas = [primera, cuotaDesde(primera, 1, sumarDias(primera, 1)), cuotaDesde(primera, 2, sumarDias(primera, 1))].filter((x) => x <= HOY)
    expect(hechos[0]! + hechos[1]!).toBe(fechas.length)
    expect(await generarRecurrentes(c)).toBe(0)
    const suyos = await conEmpresa(c, (tx) => tx.select().from(documentosCompra).where(eq(documentosCompra.recurrenteId, r)).orderBy(documentosCompra.fecha))
    expect(suyos.map((x) => [x.estado, x.numero, x.fecha, x.vence, x.total])).toEqual(fechas.map((f) => ['borrador', null, f, sumarDias(f, 5), 12100n]))
    expect(suyos.every((x) => !x.asientoId)).toBe(true)
    expect((await obtenerGasto(c, suyos[0]!.id))!.faltas).toContain('numero')

    // Sube la cuota: la siguiente ya sale con el importe nuevo
    const ultimo = suyos.at(-1)!
    await guardarGasto(c, ultimo.id, esquemaGasto.parse({ clase: 'factura', contactoId: casero, numero: `S-${++n}`, fecha: ultimo.fecha, vence: ultimo.vence, regimen: 'nacional', conDatos: true, retencion: null, cuotaRetencion: '', total: '242', pagadoMedio: null, empleadoId: null, pagadoFecha: null, noDuplicado: true, notas: '', lineas: [{ concepto: '', cuenta: '62900000', base: '200', iva: 'iva21', cuota: '42', deduciblePct: '100', etiquetas: '' }] } satisfies EntradaGasto))
    await confirmarGasto(c, ultimo.id)
    expect((await listarRecurrentes(c)).find((x) => x.id === r)).toMatchObject({ total: 24200n, proveedor: 'Casero SL', pausado: false })
    await pausarRecurrente(c, r, true)
    await conEmpresa(c, (tx) => tx.update(gastosRecurrentes).set({ proxima: AYER }).where(eq(gastosRecurrentes.id, r)))
    expect(await generarRecurrentes(c)).toBe(0)
    await pausarRecurrente(c, r, false)
    const [f] = await conEmpresa(c, (tx) => tx.select().from(gastosRecurrentes).where(eq(gastosRecurrentes.id, r)))
    expect(f!.proxima! >= HOY).toBe(true)
    await conEmpresa(c, (tx) => tx.update(gastosRecurrentes).set({ proxima: AYER, hasta: HOY }).where(eq(gastosRecurrentes.id, r)))
    await generarRecurrentes(c)
    const nuevo = (await conEmpresa(c, (tx) => tx.select().from(documentosCompra).where(eq(documentosCompra.recurrenteId, r)))).find((x) => x.fecha === AYER)!
    expect(nuevo.total).toBe(24200n)
    await quitarRecurrente(c, r)
    expect((await listarRecurrentes(c)).some((x) => x.id === r)).toBe(false)
    await expect(quitarRecurrente(c, r)).rejects.toThrow('ya no existe')
  })

  it('avisa si además llega la factura de verdad', async () => {
    const otro = await crearContacto(c, esquemaContacto.parse({ esProveedor: 'on', tipo: 'empresa', razonSocial: 'Gestoría SL', nif: 'B76543214', direccion: 'Calle 1', codigoPostal: '28014', municipio: 'Madrid', provincia: 'Madrid' }))
    const id = await gasto({ contactoId: otro, fecha: sumarMeses(HOY, -1) })
    await confirmarGasto(c, id)
    await repetirGasto(c, id, { cadaMeses: 1, proxima: AYER, hasta: AYER })
    expect(await generarRecurrentes(c)).toBe(1)
    const llega = (await obtenerGasto(c, await gasto({ contactoId: otro, noDuplicado: false, total: '130', lineas: [{ concepto: '', cuenta: '62900000', base: '130', iva: 'exenta20', cuota: '', deduciblePct: '100', etiquetas: '' }] })))!
    expect([llega.faltas, llega.duplicados.map((x) => x.motivo)]).toEqual([['duplicado'], ['repetido']])
  })
})

describe('permisos, empresas y base de datos', () => {
  it('un empleado apunta lo suyo a su nombre, ve solo su saldo y no se paga a sí mismo', async () => {
    const e = await conRol('empleado', 'Pepe Gil')
    // Aunque mande a otra persona, es él
    const id = await viaje({ empleadoId: ana }, e), tique = await gasto({ pagadoMedio: 'empleado', empleadoId: ana }, e)
    expect((await obtenerGasto(e, id))!.empleado!.nombre).toBe('Pepe Gil')
    await confirmarGasto(e, id)
    await confirmarGasto(e, tique)
    const lista = await listarEmpleados(e)
    expect(lista.map((x) => [x.nombre, x.saldo])).toEqual([['Pepe Gil', 14700n]])
    expect(await obtenerEmpleado(e, ana)).toBeNull()
    expect((await obtenerEmpleado(e, lista[0]!.id))!.movimientos).toHaveLength(2)
    await expect(devolver(e, lista[0]!.id, { fecha: HOY, importe: 100n, medio: 'caja' })).rejects.toBeInstanceOf(SinPermiso)
    await expect(guardarEmpleado(e, null, { nombre: 'Otro', tipo: 'empleado' })).rejects.toBeInstanceOf(SinPermiso)
    await expect(repetirGasto(e, tique, { cadaMeses: 1, proxima: sumarDias(HOY, 9), hasta: null })).rejects.toBeInstanceOf(SinPermiso)
    await expect(listarRecurrentes(e)).rejects.toBeInstanceOf(SinPermiso)
    // Cobrado ya, no puede reabrirlo por su cuenta; quien lleva las cuentas, sí
    await devolver(c, lista[0]!.id, { fecha: HOY, importe: 14700n, medio: 'banco' })
    await expect(reabrirGasto(e, tique)).rejects.toThrow('ya te ha devuelto')
    await reabrirGasto(c, tique)
    expect(await saldo(lista[0]!.id)).toBe(-12100n)
  })

  it('el asesor mira y no toca, y otra empresa no ve nada', async () => {
    const a = await conRol('asesor')
    expect((await listarEmpleados(a)).length).toBeGreaterThan(1)
    await listarRecurrentes(a)
    await expect(devolver(a, ana, { fecha: HOY, importe: 1n, medio: 'caja' })).rejects.toBeInstanceOf(SinPermiso)
    await expect(generarRecurrentes(a)).rejects.toBeInstanceOf(SinPermiso)
    for (const x of [empleados, tramos, reembolsos, gastosRecurrentes]) expect((await conEmpresa(otra, (tx) => tx.select().from(x).where(eq(x.empresaId, c.empresaId)))).length).toBe(0)
    await expect(devolver(otra, ana, { fecha: HOY, importe: 1n, medio: 'caja' })).rejects.toThrow('ya no existe')
  })

  it('la base de datos no deja cambiar lo confirmado ni lo devuelto', async () => {
    const [t1] = (await conEmpresa(c, (tx) => tx.execute<{ id: string }>(sql`select t.id from tramos t join documentos_compra d on d.id = t.documento_id where d.estado = 'confirmado' limit 1`))).rows
    expect(await codigo(conEmpresa(c, (tx) => tx.update(tramos).set({ importe: 1n }).where(eq(tramos.id, t1!.id))))).toBe('CU003')
    expect(await codigo(conEmpresa(c, (tx) => tx.delete(tramos).where(eq(tramos.id, t1!.id))))).toBe('CU003')
    expect(await codigo(conEmpresa(c, (tx) => tx.update(reembolsos).set({ importe: 1n })))).toBe('CU003')
    expect(await codigo(conEmpresa(c, (tx) => tx.update(empleados).set({ cuenta: null }).where(eq(empleados.id, ana))))).toBe('CU003')
    expect(await codigo(conEmpresa(c, (tx) => tx.delete(empleados).where(eq(empleados.id, ana))))).toBe('42501')
  })
})
