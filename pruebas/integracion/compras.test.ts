import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bd, cerrarBd, codigoError, conEmpresa, type Contexto } from '@/db/conexion'
import { contactos, documentosCompra, lineasCompra, pagos, usuarios, type Rol } from '@/db/esquema'
import { entorno } from '@/config/entorno'
import { conDueno } from '@/db/migrar'
import { esquemaContacto } from '@/modulos/contactos/esquema'
import { crearContacto, obtenerContacto } from '@/modulos/contactos/servicio'
import { esquemaGasto, type EntradaGasto } from '@/modulos/compras/esquema'
import { anularPago, buscarCuentasGasto, buscarProveedores, confirmarGasto, crearProveedor, datosProveedor, guardarGasto, listarGastos, listarPapeleraGastos, obtenerGasto, papeleraGasto, reabrirGasto, registrarPago, resumenGastos } from '@/modulos/compras/servicio'
import { asientosDeDocumento, explicaciones, mayor } from '@/modulos/contabilidad/servicio'
import { hoy, sumarDias } from '@/modulos/dinero/fechas'
import { borrarEjemplo, crearEjemplo, mesesDeAntes } from '@/modulos/ejemplo/servicio'
import { listarEmpleados } from '@/modulos/empleados/servicio'
import { generarRecurrentes, listarRecurrentes } from '@/modulos/recurrentes/servicio'
import { crearEmpresa } from '@/modulos/empresas/servicio'
import { SinPermiso } from '@/modulos/permisos/calculo'
import { anadirMiembro, crearPropietario } from '@/modulos/usuarios/servicio'

const datos = (razonSocial: string) => ({ tipo: 'sl' as const, razonSocial, nombreComercial: null, nif: 'B12345674', direccion: 'Calle Mayor 1', codigoPostal: '28013', municipio: 'Madrid', provincia: 'Madrid', email: null, telefono: null })
const contacto = (razonSocial: string, nif: string, mas: Record<string, string> = {}) => esquemaContacto.parse({ esProveedor: 'on', tipo: 'empresa', razonSocial, nif, direccion: 'Calle Menor 2', codigoPostal: '28014', municipio: 'Madrid', provincia: 'Madrid', ...mas })
const codigo = (p: Promise<unknown>) => p.then(() => 'sin error', codigoError)
const HOY = hoy(), AYER = sumarDias(HOY, -1)

type L = EntradaGasto['lineas'][number]
const linea = (mas: Partial<L> = {}): L => ({ concepto: 'Cosa', cuenta: '62900000', base: '100', iva: 'iva21', cuota: '21', deduciblePct: '100', ...mas })
let eva: string, c: Contexto, casero: string, n = 0
const borrador = (mas: Partial<EntradaGasto> = {}, ctx = c) => guardarGasto(ctx, null, esquemaGasto.parse({
  clase: 'factura', contactoId: casero, numero: `N-${++n}`, fecha: HOY, vence: HOY, regimen: 'nacional', conDatos: true, retencion: null, cuotaRetencion: '', total: '121', pagadoMedio: null, empleadoId: null, pagadoFecha: null, noDuplicado: true, notas: '', lineas: [linea()], ...mas,
} satisfies EntradaGasto))
const confirmado = async (mas: Partial<EntradaGasto> = {}) => { const id = await borrador(mas); await confirmarGasto(c, id); return id }
const apuntes = async (id: string) => (await asientosDeDocumento(c, id)).map((a) => [a.tipo, ...a.apuntes.map((x) => `${x.cuenta} ${x.debe ? 'D' : 'H'} ${x.debe || x.haber}`)])
const conRol = async (rol: Rol): Promise<Contexto> => {
  const email = `compras-${rol}@prueba.es`
  await anadirMiembro(c, { nombre: rol, email, rol })
  return { usuarioId: (await bd().select().from(usuarios).where(eq(usuarios.email, email)))[0]!.id, empresaId: c.empresaId, origen: 'web' }
}

beforeAll(async () => {
  const [p] = await bd().select().from(usuarios).where(eq(usuarios.esPropietario, true))
  eva = p?.id ?? await crearPropietario({ nombre: 'Eva', email: 'eva@prueba.es', clave: 'una clave larga' })
  c = { usuarioId: eva, empresaId: await crearEmpresa({ usuarioId: eva, origen: 'web' }, datos('Compras SL')), origen: 'web' }
  casero = await crearContacto(c, contacto('Casero', '12345678Z', { tipo: 'autonomo' }))
})
afterAll(cerrarBd)

describe('del gasto a su asiento', () => {
  it('alquiler de 800 €, IVA 21 % y retención 19 %: se pagan 816 €', async () => {
    const id = await borrador({ retencion: 'irpf19', cuotaRetencion: '152', total: '816', lineas: [linea({ cuenta: '62100000', base: '800', cuota: '168' })] })
    expect(await asientosDeDocumento(c, id)).toEqual([])
    expect((await obtenerGasto(c, id))!).toMatchObject({ estado: 'borrador', codigo: null, faltas: [], pendiente: 0n, autor: 'Eva' })
    expect(await confirmarGasto(c, id)).toEqual({ codigo: `G${HOY.slice(2, 4)}-0001` })
    expect(await apuntes(id)).toEqual([['gasto', '62100000 D 80000', '47200000 D 16800', '41000001 H 81600', '47510000 H 15200']])
    expect(await registrarPago(c, id, { fecha: HOY, importe: 31600n, medio: 'caja' })).toEqual({ queda: 50000n })
    await expect(registrarPago(c, id, { fecha: HOY, importe: 50001n, medio: 'banco' })).rejects.toThrow('500,00')
    expect(await registrarPago(c, id, { fecha: HOY, importe: 50000n, medio: 'banco' })).toEqual({ queda: 0n })
    expect((await apuntes(id)).slice(1)).toEqual([['pago', '41000001 D 31600', '57000000 H 31600'], ['pago', '41000001 D 50000', '57200000 H 50000']])
    expect(await mayor(c, '41000001', {})).toMatchObject({ saldo: 0n })
    const asientos = await asientosDeDocumento(c, id), porques = await explicaciones(c, asientos)
    expect(porques.get(asientos[0]!.id)!.cuentas.map((x) => x.texto).join(' ')).toContain('19 % de 800,00')
    expect(porques.get(asientos[2]!.id)!.que).toContain('Casero')
    expect((await obtenerContacto(c, casero))!.cuentaProveedor).toBe('41000001')
  })

  it('el IVA que no se deduce se suma al gasto, y el reparto cuadra al céntimo', async () => {
    const id = await confirmado({ total: '133,33', lineas: [linea({ cuenta: '62200000', base: '50,01', cuota: '10,50', deduciblePct: '50' }), linea({ cuenta: '62900000', base: '60,18', cuota: '12,64', deduciblePct: '0' })] })
    expect(await apuntes(id)).toEqual([['gasto', '62200000 D 5526', '62900000 D 7282', '47200000 D 525', '41000001 H 13333']])
    expect((await obtenerGasto(c, id))!.noDeducible).toBe(1789n)
  })

  it('compra a la Unión Europea: el IVA va a los dos lados y no se paga', async () => {
    const aleman = await crearContacto(c, contacto('Maschinen GmbH', 'DE000000000', { pais: 'DE', codigoPostal: '20457' }))
    expect(await datosProveedor(c, aleman)).toMatchObject({ regimen: 'intracomunitaria', habitual: null })
    const id = await confirmado({ contactoId: aleman, regimen: 'intracomunitaria', total: '1000', lineas: [linea({ cuenta: '60000000', base: '1000', cuota: '' })] })
    expect(await apuntes(id)).toEqual([['gasto', '60000000 D 100000', '47200000 D 21000', '40000001 H 100000', '47700000 H 21000']])
    await expect(confirmarGasto(c, await borrador({ regimen: 'intracomunitaria', total: '100', lineas: [linea({ cuota: '' })] }))).rejects.toThrow('Unión Europea')
    await expect(confirmarGasto(c, await borrador({ contactoId: aleman }))).rejects.toThrow('no lleva IVA español')
  })

  it('un bien para varios años va a inmovilizado, a corto o a largo plazo', async () => {
    const tienda = await crearContacto(c, contacto('Informática SA', 'A58818501'))
    const suma = { contactoId: tienda, total: '1210', lineas: [linea({ cuenta: '21700000', base: '1000', cuota: '210' })] }
    expect(await apuntes(await confirmado(suma))).toEqual([['gasto', '21700000 D 100000', '47200000 D 21000', '52300001 H 121000']])
    expect((await apuntes(await confirmado({ ...suma, vence: sumarDias(HOY, 800) })))[0]!.at(-1)).toMatch(/^173\d+ H 121000$/)
  })

  it('un abono resta, y el dinero entra', async () => {
    const id = await confirmado({ total: '-121', lineas: [linea({ base: '-100', cuota: '-21' })] })
    expect(await obtenerGasto(c, id)).toMatchObject({ pendiente: -12100n })
    expect(await registrarPago(c, id, { fecha: HOY, importe: 12100n, medio: 'banco' })).toEqual({ queda: 0n })
    expect(await apuntes(id)).toEqual([['gasto', '41000001 D 12100', '62900000 H 10000', '47200000 H 2100'], ['devolucion_gasto', '57200000 D 12100', '41000001 H 12100']])
  })

  it('un tique sin proveedor solo vale si no se deduce el IVA', async () => {
    const tique = { clase: 'tique' as const, contactoId: null, numero: '', vence: null, conDatos: false, pagadoMedio: 'caja' as const, pagadoFecha: null }
    await expect(confirmarGasto(c, await borrador(tique))).rejects.toThrow('elegir el proveedor')
    const id = await confirmado({ ...tique, lineas: [linea({ deduciblePct: '0' })] })
    expect(await apuntes(id)).toEqual([['gasto', '62900000 D 12100', '41000000 H 12100'], ['pago', '41000000 D 12100', '57000000 H 12100']])
    expect(await obtenerGasto(c, id)).toMatchObject({ pendiente: 0n, pagadoFecha: HOY })
  })
})

describe('lo que no deja confirmar', () => {
  it('si no cuadra, falta algo o la fecha es futura, avisa y no hace asiento', async () => {
    const casos: [Partial<EntradaGasto>, string][] = [
      [{ total: '120,99' }, '0,01'], [{ total: '121,50' }, 'faltan 0,50'], [{ total: '' }, 'total del documento'], [{ numero: ' ' }, 'número de la factura'], [{ lineas: [] }, 'en qué'],
      [{ lineas: [linea({ cuenta: '' })] }, 'tipo de gasto'], [{ lineas: [linea({ cuenta: '70000000' })] }, 'tipo de gasto'], [{ contactoId: null }, 'proveedor'], [{ fecha: sumarDias(HOY, 1) }, 'futura'], [{ pagadoMedio: 'banco', pagadoFecha: sumarDias(HOY, 2) }, 'pago no puede'],
    ]
    for (const [x, texto] of casos) {
      const id = await borrador(x)
      await expect(confirmarGasto(c, id), texto).rejects.toThrow(texto)
      expect(await asientosDeDocumento(c, id)).toEqual([])
    }
    const sinNif = await crearContacto(c, contacto('Sin papeles', ''))
    await expect(confirmarGasto(c, await borrador({ contactoId: sinNif }))).rejects.toThrow('NIF del proveedor')
  })

  it('duplicados: mismo número, escrito de otra forma, o misma fecha e importe', async () => {
    const k = await crearContacto(c, contacto('Repetida SL', 'B58818501')), base = { contactoId: k, fecha: AYER, noDuplicado: false }
    await confirmado({ ...base, numero: 'FA-2027/015' })
    const igual = await borrador({ ...base, fecha: HOY, numero: 'fa 2027 015', total: '242', lineas: [linea({ base: '200', cuota: '42' })] })
    expect((await obtenerGasto(c, igual))!.duplicados.map((x) => x.motivo)).toEqual(['numero'])
    await expect(confirmarGasto(c, igual)).rejects.toThrow('repetido')
    const importe = await borrador({ ...base, numero: 'OTRA' })
    expect((await obtenerGasto(c, importe))!.duplicados.map((x) => x.motivo)).toEqual(['importe'])
    await expect(confirmarGasto(c, importe)).rejects.toThrow('repetido')
    await papeleraGasto(c, igual, true)
    await guardarGasto(c, importe, esquemaGasto.parse({ clase: 'factura', contactoId: k, numero: 'OTRA', fecha: AYER, vence: null, regimen: 'nacional', conDatos: true, retencion: null, cuotaRetencion: '', total: '121', pagadoMedio: null, empleadoId: null, pagadoFecha: null, noDuplicado: true, notas: '', lineas: [linea()] }))
    expect((await confirmarGasto(c, importe)).codigo).toMatch(/^G/)
  })

  it('dos confirmaciones a la vez del mismo gasto hacen un solo asiento', async () => {
    const id = await borrador()
    expect((await Promise.allSettled([confirmarGasto(c, id), confirmarGasto(c, id)])).map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected'])
    expect(await asientosDeDocumento(c, id)).toHaveLength(1)
  })
})

describe('corregir', () => {
  it('reabrir hace el asiento contrario, deshace el pago hecho al confirmar y conserva el número', async () => {
    const id = await confirmado({ pagadoMedio: 'banco', pagadoFecha: HOY }), antes = (await obtenerGasto(c, id))!
    await reabrirGasto(c, id)
    expect(await obtenerGasto(c, id)).toMatchObject({ estado: 'borrador', codigo: antes.codigo, faltas: [] })
    expect((await apuntes(id)).map((x) => x[0])).toEqual(['gasto', 'pago', 'anulacion_pago', 'anulacion_gasto'])
    await confirmarGasto(c, id)
    const ahora = (await obtenerGasto(c, id))!
    expect(ahora).toMatchObject({ codigo: antes.codigo, estado: 'confirmado', pendiente: 0n })
    const asientos = await asientosDeDocumento(c, id), suma = new Map<string, bigint>()
    for (const a of asientos) for (const x of a.apuntes) suma.set(x.cuenta, (suma.get(x.cuenta) ?? 0n) + x.debe - x.haber)
    expect(Object.fromEntries(suma)).toEqual({ 62900000: 10000n, 47200000: 2100n, 41000001: 0n, 57200000: -12100n })
    expect([...(await explicaciones(c, asientos)).values()]).toHaveLength(6)
  })

  it('con otros pagos, primero hay que anularlos; y un pago se anula una sola vez', async () => {
    const id = await confirmado()
    await registrarPago(c, id, { fecha: HOY, importe: 100n, medio: 'banco' })
    await expect(reabrirGasto(c, id)).rejects.toThrow('Anúlalos')
    const pago = (await obtenerGasto(c, id))!.pagos[0]!.id
    await anularPago(c, pago)
    await expect(anularPago(c, pago)).rejects.toThrow('ya estaba anulado')
    expect(await obtenerGasto(c, id)).toMatchObject({ pendiente: 12100n })
    await reabrirGasto(c, id)
  })

  it('la base de datos tampoco deja tocar un gasto confirmado ni pagar de más', async () => {
    const id = await confirmado()
    await conEmpresa(c, async (tx) => {
      expect(await codigo(tx.transaction((t) => t.update(documentosCompra).set({ total: 1n }).where(eq(documentosCompra.id, id))))).toBe('CU003')
      expect(await codigo(tx.transaction((t) => t.update(lineasCompra).set({ base: 1n }).where(eq(lineasCompra.documentoId, id))))).toBe('CU003')
      expect(await codigo(tx.transaction((t) => t.execute(sql`delete from documentos_compra where id = ${id}`)))).toBe('42501')
      const { rows: [a] } = await tx.execute<{ id: string }>(sql`select asiento_id as id from documentos_compra where id = ${id}`)
      expect(await codigo(tx.transaction((t) => t.insert(pagos).values({ empresaId: c.empresaId, documentoId: id, fecha: HOY, importe: 12101n, medio: 'banco', asientoId: a!.id })))).toBe('CU004')
    })
  })
})

describe('ayudas para rellenar', () => {
  it('aprende la cuenta del proveedor de su último gasto confirmado', async () => {
    const k = await crearProveedor(c, contacto('Gasolinera SL', 'B65410011'))
    expect(await crearProveedor(c, contacto('La misma con otro nombre', 'B65410011'))).toBe(k)
    await confirmado({ contactoId: k, lineas: [linea({ cuenta: '62800000', deduciblePct: '50' })] })
    expect(await datosProveedor(c, k)).toMatchObject({ habitual: { cuenta: '62800000', nombreCuenta: 'Suministros', deduciblePct: '50', iva: 'iva21' } })
    await confirmado({ contactoId: k, lineas: [linea({ cuenta: '62900000' })] })
    expect((await datosProveedor(c, k))!.habitual!.cuenta).toBe('62900000')
    expect((await buscarProveedores(c, 'gasolin')).map((x) => x.id)).toEqual([k])
  })

  it('encuentra la cuenta con palabras corrientes', async () => {
    const primera = async (q: string) => (await buscarCuentasGasto(c, q))[0]?.codigo
    expect(await Promise.all(['alquiler', 'luz', 'gestoría', 'ordenador', '625', 'asesor'].map(primera))).toEqual(['62100000', '62800000', '62300000', '21700000', '62500000', '62300000'])
    expect((await buscarCuentasGasto(c, '')).length).toBe(8)
    expect(await buscarCuentasGasto(c, 'clientes')).toEqual([])
  })
})

describe('permisos, listado y separación', () => {
  it('un empleado apunta los suyos, no ve los demás y no paga', async () => {
    const e = await conRol('empleado'), ajeno = await confirmado()
    const mio = await borrador({}, e)
    await confirmarGasto(e, mio)
    expect((await listarGastos(e, {})).filas.map((x) => x.id)).toEqual([mio])
    expect(await obtenerGasto(e, ajeno)).toBeNull()
    await expect(reabrirGasto(e, ajeno)).rejects.toThrow('ya no existe')
    await expect(registrarPago(e, mio, { fecha: HOY, importe: 100n, medio: 'banco' })).rejects.toThrow(SinPermiso)
    expect(await resumenGastos(e)).toMatchObject({ hay: 1, porConfirmar: 0, pendiente: 12100n })
    const asesor = await conRol('asesor')
    expect((await listarGastos(asesor, {})).cuantos).toBeGreaterThan(5)
    await expect(borrador({}, asesor)).rejects.toThrow(SinPermiso)
  })

  it('filtros, papelera y otra empresa', async () => {
    const id = await borrador({ numero: 'RARA-77', fecha: AYER })
    expect((await listarGastos(c, { q: 'rara-77' })).filas.map((x) => x.id)).toEqual([id])
    expect((await listarGastos(c, { q: 'rara-77', situacion: 'pagada' })).cuantos).toBe(0)
    for (const situacion of ['borrador', 'pendiente', 'parcial', 'vencida', 'pagada', 'a_favor'] as const) await listarGastos(c, { situacion, orden: 'proveedor' })
    await papeleraGasto(c, id, true)
    expect((await listarPapeleraGastos(c)).map((x) => x.id)).toContain(id)
    await papeleraGasto(c, id, false)
    const otra: Contexto = { usuarioId: eva, empresaId: await crearEmpresa({ usuarioId: eva, origen: 'web' }, datos('Otra SL')), origen: 'web' }
    expect(await obtenerGasto(otra, id)).toBeNull()
    await expect(borrador({}, otra)).rejects.toThrow('ya no existe')
    await expect(confirmarGasto(otra, id)).rejects.toThrow('ya no existe')
  })

  it('20.000 gastos se listan en menos de un segundo', async () => {
    const empresaId = await crearEmpresa({ usuarioId: eva, origen: 'web' }, datos('Muchos SL')), m: Contexto = { ...c, empresaId }
    const k = await crearContacto(m, contacto('Proveedor Grande', 'B12345674'))
    await conDueno(entorno.bdDueno, async (x) => { await x.query('insert into documentos_compra (empresa_id, creado_por, clase, contacto_id, numero, fecha, vence, total, base, cuota_iva) select $1, $2, $3, $4, n::text, current_date - (n % 700), current_date, 12100, 10000, 2100 from generate_series(1, 20000) n', [empresaId, eva, 'factura', k]); await x.query('analyze documentos_compra') })
    const antes = performance.now()
    expect((await listarGastos(m, { q: 'grande', orden: 'proveedor' })).cuantos).toBe(20000)
    await resumenGastos(m)
    expect(performance.now() - antes).toBeLessThan(1000)
    // Abrir uno busca entre todos si está repetido
    const id = await borrador({ contactoId: k, numero: '1-9.999', noDuplicado: false }, m), luego = performance.now()
    expect((await obtenerGasto(m, id))!.duplicados[0]).toMatchObject({ numero: '19999', motivo: 'numero' })
    await listarEmpleados(m)
    await generarRecurrentes(m)
    await listarRecurrentes(m)
    expect(performance.now() - luego).toBeLessThan(1000)
  })

  it('la empresa de ejemplo trae gastos cuadrados y se borra entera', async () => {
    const empresaId = await crearEjemplo({ usuarioId: eva, origen: 'web' }), m: Contexto = { ...c, empresaId }
    expect(await resumenGastos(m)).toMatchObject({ hay: 12 + 2 * mesesDeAntes().length, porConfirmar: 1 })
    await borrarEjemplo(m)
    expect(await bd().select().from(contactos).where(eq(contactos.empresaId, empresaId))).toEqual([])
  })
})
