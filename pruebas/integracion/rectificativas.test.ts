import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bd, cerrarBd, codigoError, conEmpresa, type Contexto } from '@/db/conexion'
import { cobros, registrosFacturacion, usuarios } from '@/db/esquema'
import { esquemaContacto } from '@/modulos/contactos/esquema'
import { crearContacto, obtenerContacto } from '@/modulos/contactos/servicio'
import { explicar } from '@/modulos/contabilidad/porque'
import { asientosDeDocumento, datosPorque, listarCuentas, mayor } from '@/modulos/contabilidad/servicio'
import { hoy, sumarDias } from '@/modulos/dinero/fechas'
import { crearEmpresa, editarFacturacion } from '@/modulos/empresas/servicio'
import { comprobarCadena } from '@/modulos/facturacion/servicio'
import { crearPropietario } from '@/modulos/usuarios/servicio'
import { esquemaBorrador, type EntradaBorrador } from '@/modulos/ventas/esquema'
import { pdfFactura } from '@/modulos/ventas/pdf'
import { anularCobro, crearRectificativa, devolverDinero, duplicarFactura, emitirFactura, guardarBorrador, listarFacturas, listarSeries, obtenerFactura, registrarCobro, resumenInicio } from '@/modulos/ventas/servicio'
import type { Motivo } from '@/modulos/ventas/tipos'

const HOY = hoy(), AA = HOY.slice(2, 4)
let c: Contexto, series: Record<string, string>, cliente: string
const contacto = (razonSocial: string, mas: Record<string, string> = {}) => crearContacto(c, esquemaContacto.parse({ esCliente: 'on', tipo: 'autonomo', razonSocial, nif: '12345678Z', direccion: 'Calle Menor 2', codigoPostal: '28014', municipio: 'Madrid', provincia: 'Madrid', ...mas }))
const linea = (cantidad: string, precio: string, iva = 'iva21', mas: Partial<EntradaBorrador['lineas'][number]> = {}) => ({ productoId: null, tipo: 'producto' as const, concepto: 'Café', cantidad, precio, descuento: '0', iva, ...mas })
const entrada = (mas: Partial<EntradaBorrador> = {}) => esquemaBorrador.parse({
  contactoId: cliente, serieId: series[mas.clase ?? 'factura'], fecha: HOY, fechaOperacion: null, descuento: '0', preciosConIva: false, retencion: null, formaPago: 'transferencia', plazos: [{ dias: 30, pct: '100' }], notas: '', lineas: [linea('10', '10')], ...mas,
})
const emitida = async (mas: Partial<EntradaBorrador> = {}) => { const id = await guardarBorrador(c, null, entrada(mas)); await emitirFactura(c, id); return id }
/** Corrige y, si se dan líneas, deja solo esas. */
const corregir = async (id: string, motivo: Motivo, lineas?: EntradaBorrador['lineas'], porcentaje: string | null = null) => {
  const r = await crearRectificativa(c, id, { motivo, porcentaje })
  if (lineas) await guardarBorrador(c, r, entrada({ serieId: series.rectificativa, contactoId: null, lineas }))
  await emitirFactura(c, r)
  return r
}
const apuntes = async (id: string) => (await asientosDeDocumento(c, id))[0]!.apuntes.map((a) => [a.cuenta, a.debe, a.haber])
const registro = async (id: string) => (await conEmpresa(c, (tx) => tx.select().from(registrosFacturacion).where(eq(registrosFacturacion.documentoId, id))))[0]!.datos

beforeAll(async () => {
  const [p] = await bd().select().from(usuarios).where(eq(usuarios.esPropietario, true))
  const usuarioId = p?.id ?? await crearPropietario({ nombre: 'Eva', email: 'eva@prueba.es', clave: 'una clave larga' })
  const empresaId = await crearEmpresa({ usuarioId, origen: 'web' }, { tipo: 'sl', razonSocial: 'Corrige SL', nombreComercial: null, nif: 'B12345674', direccion: 'Calle Mayor 1', codigoPostal: '28013', municipio: 'Madrid', provincia: 'Madrid', email: null, telefono: null })
  c = { usuarioId, empresaId, origen: 'web' }
  series = Object.fromEntries((await listarSeries(c)).map((s) => [s.clase, s.id]))
  cliente = await contacto('Bar Lola')
})
afterAll(cerrarBd)

describe('una rectificativa corrige la factura', () => {
  it('devolución de una parte: 121 € menos 36,30 € quedan en 84,70 €', async () => {
    const id = await emitida()
    const r = await corregir(id, 'devolucion', [linea('-3', '10')])
    const f = (await obtenerFactura(c, id))!, x = (await obtenerFactura(c, r))!
    expect(x).toMatchObject({ codigo: `R${AA}-0001`, tipoFactura: 'R1', total: -3630n, pendiente: 0n, original: { codigo: `F${AA}-0001` }, cliente: { nif: '12345678Z' } })
    expect(f).toMatchObject({ total: 12100n, rectificado: -3630n, pendiente: 8470n })
    expect(f.vencimientos.map((v) => v.pendiente)).toEqual([8470n])
    // Apartado 7.3 de la especificación: 708 y 477 al Debe, 430 al Haber
    expect(await apuntes(r)).toEqual([['43000001', 0n, 3630n], ['70800000', 3000n, 0n], ['47700000', 630n, 0n]])
    expect(await registro(r)).toMatchObject({ TipoFactura: 'R1', TipoRectificativa: 'I', FacturasRectificadas: [{ NumSerieFactura: `F${AA}-0001` }], ImporteTotal: '-36.30' })
    await expect(registrarCobro(c, id, { fecha: HOY, importe: 8471n, medio: 'banco' })).rejects.toThrow('84,70')
    await registrarCobro(c, id, { fecha: HOY, importe: 8470n, medio: 'banco' })
    expect((await mayor(c, '43000001', {}))!.saldo).toBe(0n)
    const [a] = await asientosDeDocumento(c, r)
    expect(explicar(a!, (await datosPorque(c, [r])).get(r)!).que).toContain('Motivo: devolución')
    expect((await pdfFactura(x)).subarray(0, 5).toString()).toBe('%PDF-')
  })

  it('no deja quitar más de lo facturado, ni con otro IVA, ni dos a la vez', async () => {
    const id = await emitida()
    await expect(corregir(id, 'devolucion', [linea('-11', '10')])).rejects.toThrow('más de lo que queda')
    await expect(corregir(id, 'devolucion', [linea('-1', '10', 'iva10')])).rejects.toThrow('más de lo que queda')
    const dos = await Promise.all([1, 2].map(() => crearRectificativa(c, id, { motivo: 'devolucion', porcentaje: null })))
    const r = await Promise.allSettled(dos.map((x) => emitirFactura(c, x)))
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
    expect(await obtenerFactura(c, id)).toMatchObject({ rectificado: -12100n, pendiente: 0n, vence: null })
    expect((await listarFacturas(c, { situacion: 'rectificada' })).filas.map((x) => x.id)).toEqual([id])
    await expect(crearRectificativa(c, dos[0]!, { motivo: 'error', porcentaje: null })).rejects.toThrow('ya emitida')
    await expect(duplicarFactura(c, dos[0]!)).rejects.toThrow()
  })

  it('si ya estaba cobrada, se devuelve el dinero', async () => {
    const id = await emitida()
    await registrarCobro(c, id, { fecha: HOY, importe: 12100n, medio: 'banco' })
    await expect(devolverDinero(c, id, { fecha: HOY, importe: 1n, medio: 'banco' })).rejects.toThrow('nada que devolver')
    await corregir(id, 'devolucion', [linea('-1', '10')])
    expect((await obtenerFactura(c, id))!.pendiente).toBe(-1210n)
    expect((await listarFacturas(c, { situacion: 'devolver' })).filas.map((x) => x.id)).toEqual([id])
    await expect(devolverDinero(c, id, { fecha: HOY, importe: 1211n, medio: 'caja' })).rejects.toThrow('12,10')
    const [k] = (await obtenerFactura(c, id))!.cobros
    const fuerza = (importe: bigint) => conEmpresa(c, (tx) => tx.insert(cobros).values({ empresaId: c.empresaId, documentoId: id, fecha: HOY, importe, medio: 'banco', asientoId: k!.asientoId })).then(() => 'sin error', codigoError)
    expect([await fuerza(-1211n), await fuerza(1n)]).toEqual(['CU004', 'CU004'])
    expect(await devolverDinero(c, id, { fecha: HOY, importe: 1210n, medio: 'caja' })).toEqual({ queda: 0n })
    expect((await obtenerFactura(c, id))!.pendiente).toBe(0n)
    expect((await asientosDeDocumento(c, id)).at(-1)).toMatchObject({ tipo: 'devolucion', apuntes: [{ cuenta: '57000000', haber: 1210n }, { cuenta: '43000001', debe: 1210n }] })
    await expect(anularCobro(c, k!.id)).rejects.toThrow('Anula antes la devolución')
    await anularCobro(c, (await obtenerFactura(c, id))!.cobros.find((x) => x.importe < 0n)!.id)
    expect((await obtenerFactura(c, id))!.pendiente).toBe(-1210n)
  })

  it('cada motivo va a su cuenta y con su clave', async () => {
    const casos: [Motivo, string | null, string, string][] = [['pronto_pago', '2', '70600000', 'R1'], ['rappel', '5', '70900000', 'R1'], ['descuento', '10', '70800000', 'R1'], ['error', null, '70000000', 'R4'], ['impuesto', null, '70000000', 'R1'], ['datos', null, '70000000', 'R4']]
    for (const [motivo, pct, cuenta, clave] of casos) {
      const r = await corregir(await emitida({ lineas: [linea('10', '10'), linea('1', '50', 'iva10')] }), motivo, undefined, pct)
      expect((await obtenerFactura(c, r))!.tipoFactura, motivo).toBe(clave)
      expect((await apuntes(r))[1]![0], motivo).toBe(cuenta)
      if (motivo === 'pronto_pago') expect((await obtenerFactura(c, r))!.total).toBe(-(242n + 110n))
    }
  })

  it('anular entera una factura con descuento, IVA incluido y retención deja exactamente cero', async () => {
    const id = await emitida({ descuento: '7.5', preciosConIva: true, retencion: 'irpf7', lineas: [linea('3', '19,99'), linea('2', '4,55', 'iva10', { descuento: '3' }), linea('1', '0,33', 'iva4', { tipo: 'servicio' })] })
    const r = await corregir(id, 'datos')
    const a = (await obtenerFactura(c, id))!, b = (await obtenerFactura(c, r))!
    expect([b.base + a.base, b.cuotaIva + a.cuotaIva, b.cuotaRetencion + a.cuotaRetencion, b.total + a.total]).toEqual([0n, 0n, 0n, 0n])
  })

  it('una corrección al alza añade su vencimiento', async () => {
    const id = await emitida()
    await registrarCobro(c, id, { fecha: HOY, importe: 12100n, medio: 'banco' })
    await corregir(id, 'error', [linea('-10', '10'), linea('10', '12')])
    expect(await obtenerFactura(c, id)).toMatchObject({ rectificado: 2420n, pendiente: 2420n, vence: sumarDias(HOY, 30) })
    expect((await listarFacturas(c, { situacion: 'parcial' })).filas.map((x) => [x.id, x.vence])).toContainEqual([id, sumarDias(HOY, 30)])
  })
})

describe('tiques', () => {
  it('sin cliente, en su serie, y con su límite', async () => {
    const tique = (mas: Partial<EntradaBorrador> = {}) => emitida({ clase: 'simplificada', contactoId: null, preciosConIva: true, lineas: [linea('1', '400')], ...mas })
    const id = await tique()
    expect(await obtenerFactura(c, id)).toMatchObject({ codigo: `S${AA}-0001`, tipoFactura: 'F2', cliente: null, total: 40000n })
    expect((await apuntes(id))[0]).toEqual(['43000000', 40000n, 0n])
    expect(await registro(id)).not.toHaveProperty('Destinatarios')
    await registrarCobro(c, id, { fecha: HOY, importe: 40000n, medio: 'caja' })
    expect((await pdfFactura((await obtenerFactura(c, id))!)).length).toBeGreaterThan(1000)
    await expect(tique({ lineas: [linea('1', '400,01')] })).rejects.toThrow('400,00')
    await expect(tique({ lineas: [linea('1', '10', 'exportacion')] })).rejects.toThrow('factura completa')
    await expect(tique({ serieId: series.factura })).rejects.toThrow('otro tipo de documento')
    await editarFacturacion(c, { iban: null, colorFactura: null, pieFactura: null, tiqueAmplio: true })
    await tique({ lineas: [linea('1', '3000')] })
    await expect(tique({ lineas: [linea('1', '3000,01')] })).rejects.toThrow('3.000,00')
    const r = await corregir(id, 'devolucion')
    expect(await obtenerFactura(c, r)).toMatchObject({ tipoFactura: 'R5', total: -40000n, cliente: null })
    await devolverDinero(c, id, { fecha: HOY, importe: 40000n, medio: 'caja' })
    // Quedan los 3.000 € del otro tique
    expect((await mayor(c, '43000000', {}))!.saldo).toBe(300000n)
  })
})

describe('todos los tipos de IVA', () => {
  it('Unión Europea, exportación e inversión del sujeto pasivo', async () => {
    const pt = await contacto('Porto Lda', { tipo: 'empresa', pais: 'PT', nif: '500000000', codigoPostal: '4050-262', municipio: 'Oporto', provincia: '' })
    const us = await contacto('Boston Inc', { tipo: 'empresa', pais: 'US', nif: 'US-123', codigoPostal: '02108', municipio: 'Boston', provincia: '' })
    const cn = await contacto('Canaria SL', { codigoPostal: '35001', municipio: 'Las Palmas', provincia: 'Las Palmas' })
    const con = (contactoId: string, iva: string, tipo: 'producto' | 'servicio') => emitida({ contactoId, lineas: [linea('1', '100', iva, { tipo })] })
    for (const [k, iva, tipo, calificacion] of [[pt, 'ue_bienes', 'producto', 'E5'], [pt, 'ue_servicios', 'servicio', 'N2'], [us, 'exportacion', 'producto', 'E2'], [us, 'fuera_servicios', 'servicio', 'N2'], [cn, 'fuera_servicios', 'servicio', 'N2'], [cliente, 'inversion', 'servicio', 'S2']] as const) {
      const id = await con(k, iva, tipo), f = (await obtenerFactura(c, id))!
      expect(f, iva).toMatchObject({ total: 10000n, cuotaIva: 0n, desglose: [{ calificacion }] })
      expect(f.desglose[0]!.mencion, iva).toMatch(/artículo (25|69|21|84)/)
    }
    expect(await registro(await con(pt, 'ue_bienes', 'producto'))).toMatchObject({ Destinatarios: [{ IDOtro: { CodigoPais: 'PT', IDType: '02', ID: 'PT500000000' } }], Desglose: [{ OperacionExenta: 'E5' }] })
    await expect(con(cliente, 'ue_bienes', 'producto')).rejects.toThrow('NIF-IVA')
    await expect(con(pt, 'fuera_servicios', 'servicio')).rejects.toThrow('fuera de la Unión Europea')
    await expect(con(pt, 'ue_bienes', 'servicio')).rejects.toThrow('líneas de tipo producto')
    await expect(con(us, 'fuera_servicios', 'producto')).rejects.toThrow('líneas de tipo servicio')
  })

  it('recargo de equivalencia, también al corregir', async () => {
    const tienda = await contacto('Ultramarinos Pepa', { recargo: 'on' })
    expect((await obtenerContacto(c, tienda))!.recargo).toBe(true)
    const id = await emitida({ contactoId: tienda, lineas: [linea('1', '100'), linea('1', '50', 'iva21', { tipo: 'servicio' })] })
    expect(await obtenerFactura(c, id)).toMatchObject({ base: 15000n, cuotaIva: 3150n, cuotaRecargo: 520n, total: 18670n })
    expect((await apuntes(id)).at(-1)).toEqual(['47700001', 0n, 520n])
    expect(await registro(id)).toMatchObject({ CuotaTotal: '36.70', ImporteTotal: '186.70' })
    const r = await corregir(id, 'devolucion', [linea('-1', '100')])
    expect((await obtenerFactura(c, r))!.total).toBe(-12620n)
    const mal = (mas: Record<string, string>) => esquemaContacto.safeParse({ esCliente: 'on', tipo: 'empresa', razonSocial: 'x', recargo: 'on', ...mas })
    expect(mal({ nif: 'B12345674' }).error?.issues[0]?.message).toContain('sociedades')
    expect(mal({ pais: 'FR' }).error?.issues[0]?.message).toContain('España')
  })
})

it('al final todo cuadra: saldos, clientes y cadena', async () => {
  const cuentas = await listarCuentas(c, {}), suma = (xs: bigint[]) => xs.reduce((a, b) => a + b, 0n)
  expect(suma(cuentas.map((x) => x.debe - x.haber))).toBe(0n)
  const { pendiente } = await listarFacturas(c, {})
  expect(suma(cuentas.filter((x) => x.codigo.startsWith('430')).map((x) => x.debe - x.haber))).toBe(pendiente)
  expect((await resumenInicio(c)).pendiente).toBe(pendiente)
  const { rows } = await conEmpresa(c, (tx) => tx.execute(sql`select 1 from documentos_venta where estado = 'emitida' group by serie_id having max(numero) <> count(*)`))
  expect(rows).toEqual([])
  expect((await comprobarCadena(c)).bien).toBe(true)
})
