import { and, eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bd, cerrarBd, conEmpresa, type Contexto } from '@/db/conexion'
import { documentosPrevios, documentosVenta, usuarios } from '@/db/esquema'
import { esquemaContacto } from '@/modulos/contactos/esquema'
import { crearContacto, editarContacto, obtenerContacto } from '@/modulos/contactos/servicio'
import { asientosDeDocumento } from '@/modulos/contabilidad/servicio'
import { hoy, sumarDias, sumarMeses } from '@/modulos/dinero/fechas'
import { crearEmpresa } from '@/modulos/empresas/servicio'
import { esquemaPrevio, type EntradaPrevio } from '@/modulos/previos/esquema'
import { cambiarEstado, contratosPorRenovar, convertir, generarCuotas, guardarPrevio, listarPrevios, obtenerPrevio, renovarContrato, terminarPrevio } from '@/modulos/previos/servicio'
import { cuotaDesde } from '@/modulos/previos/tipos'
import { crearProducto } from '@/modulos/productos/servicio'
import { conTarifa, guardarTarifa, ponerPrecio, quitarTarifa } from '@/modulos/tarifas/servicio'
import { crearPropietario } from '@/modulos/usuarios/servicio'
import { esquemaBorrador, type EntradaBorrador } from '@/modulos/ventas/esquema'
import { repartirPortes } from '@/modulos/ventas/calculo'
import { dibujarPdf, dibujarPrevio } from '@/modulos/ventas/pdf'
import { crearRectificativa, emitirFactura, guardarBorrador, listarSeries, obtenerFactura } from '@/modulos/ventas/servicio'

const HOY = hoy(), AA = HOY.slice(2, 4)
let c: Contexto, series: Record<string, string>, cliente: string
type Linea = EntradaBorrador['lineas'][number]
const linea = (x: Partial<Linea> = {}): Linea => ({ productoId: null, tipo: 'servicio', concepto: 'Mantenimiento', cantidad: '1', precio: '100', descuento: '0', iva: 'iva21', ...x })
const suplido = (precio: string) => linea({ tipo: 'suplido', concepto: 'Tasa del registro', precio })
const comun = { fechaOperacion: null, descuento: '0', preciosConIva: false, retencion: null, formaPago: 'transferencia', plazos: [{ dias: 30, pct: '100' }], notas: '' } as const
const factura = (lineas: Linea[], mas: Partial<EntradaBorrador> = {}) => guardarBorrador(c, null, esquemaBorrador.parse({ ...comun, contactoId: cliente, serieId: series[mas.clase ?? 'factura'], fecha: HOY, lineas, ...mas }))
const contrato = async (mas: Partial<EntradaPrevio> = {}) => {
  const id = await guardarPrevio(c, null, esquemaPrevio.parse({ ...comun, clase: 'contrato', contactoId: cliente, serieId: series.contrato, fecha: HOY, fechaLimite: null, cadaMeses: 1, lineas: [linea()], ...mas }))
  await terminarPrevio(c, id)
  return id
}
const ver = async (id: string) => (await obtenerPrevio(c, id))!
const suyas = (id: string) => conEmpresa(c, (tx) => tx.select().from(documentosVenta).where(eq(documentosVenta.contratoId, id)).orderBy(documentosVenta.fechaOperacion))
/** Como si el programa hubiera estado cerrado desde entonces. */
const atrasar = (id: string, inicio: string, proxima: string) => conEmpresa(c, (tx) => tx.update(documentosPrevios).set({ fecha: inicio, proxima }).where(and(eq(documentosPrevios.empresaId, c.empresaId), eq(documentosPrevios.id, id))))

beforeAll(async () => {
  const [p] = await bd().select().from(usuarios).where(eq(usuarios.esPropietario, true))
  const usuarioId = p?.id ?? await crearPropietario({ nombre: 'Eva', email: 'eva@prueba.es', clave: 'una clave larga' })
  const empresaId = await crearEmpresa({ usuarioId, origen: 'web' }, { tipo: 'sl', razonSocial: 'Contratos SL', nombreComercial: null, nif: 'B12345674', direccion: 'Calle Mayor 1', codigoPostal: '28013', municipio: 'Madrid', provincia: 'Madrid', email: null, telefono: null })
  c = { usuarioId, empresaId, origen: 'web' }
  series = Object.fromEntries((await listarSeries(c)).map((s) => [s.clase, s.id]))
  cliente = await crearContacto(c, esquemaContacto.parse({ esCliente: 'on', tipo: 'autonomo', razonSocial: 'Bar Lola', nif: '12345678Z', direccion: 'Calle Menor 2', codigoPostal: '28014', municipio: 'Madrid', provincia: 'Madrid' }))
})
afterAll(cerrarBd)

describe('fechas de las cuotas', () => {
  it('ajusta el fin de mes sin perder el día', () => {
    expect(sumarMeses('2027-01-31', 1)).toBe('2027-02-28')
    expect(sumarMeses('2027-01-31', 2)).toBe('2027-03-31')
    expect(sumarMeses('2028-02-29', 12)).toBe('2029-02-28')
    expect(cuotaDesde('2026-11-30', 3, '2027-01-01')).toBe('2027-02-28')
    expect(cuotaDesde('2027-01-01', 1, '2026-05-01')).toBe('2027-01-01')
  })
})

describe('contratos', () => {
  it('prepara la factura del día en borrador, una sola vez', async () => {
    const id = await contrato()
    expect(await ver(id)).toMatchObject({ codigo: `CT${AA}-0001`, estado: 'activo', proxima: HOY })
    expect(await generarCuotas(c)).toBe(1)
    expect(await generarCuotas(c)).toBe(0)
    const [f] = await suyas(id)
    expect(f).toMatchObject({ estado: 'borrador', codigo: null, total: 12100n, fecha: HOY, fechaOperacion: null })
    expect(f!.notas).toContain(`Contrato CT${AA}-0001, periodo del`)
    expect(await ver(id)).toMatchObject({ proxima: sumarMeses(HOY, 1), ultimaCuota: HOY })
    expect((await obtenerFactura(c, f!.id))!.origenes).toMatchObject([{ id, clase: 'contrato' }])
    await emitirFactura(c, f!.id)
    expect((await dibujarPrevio(await ver(id))).subarray(0, 4).toString()).toBe('%PDF')
    // Volver a cambiarlo y activarlo el mismo día no repite la cuota
    await cambiarEstado(c, id, 'borrador')
    await terminarPrevio(c, id)
    expect(await generarCuotas(c)).toBe(0)
  })
  it('entrando dos a la vez, no se repite ninguna', async () => {
    const id = await contrato()
    const hechas = await Promise.all([generarCuotas(c), generarCuotas(c), generarCuotas(c)])
    expect(hechas.reduce((a, b) => a + b)).toBe(1)
    expect(await suyas(id)).toHaveLength(1)
  })
  it('si ha estado cerrado, hace todas las atrasadas con su fecha', async () => {
    const id = await contrato(), inicio = sumarMeses(sumarDias(HOY, -5), -2)
    await atrasar(id, inicio, inicio)
    expect(await generarCuotas(c)).toBe(3)
    expect((await suyas(id)).map((f) => f.fechaOperacion)).toEqual([0, 1, 2].map((n) => sumarMeses(inicio, n)))
  })
  it('las fechas anteriores al alta no se facturan', async () => {
    const id = await contrato({ fecha: sumarMeses(sumarDias(HOY, -5), -6) })
    expect((await ver(id)).proxima! >= HOY).toBe(true)
    expect(await generarCuotas(c)).toBe(0)
  })
  it('acaba en su fecha, y en pausa no factura', async () => {
    const corto = await contrato({ fechaLimite: sumarDias(HOY, 10) })
    expect((await contratosPorRenovar(c)).filas.map((x) => x.id)).toContain(corto)
    await generarCuotas(c)
    expect((await ver(corto)).proxima).toBeNull()
    const id = await contrato()
    await cambiarEstado(c, id, 'pausado')
    expect(await generarCuotas(c)).toBe(0)
    await cambiarEstado(c, id, 'activo')
    expect(await generarCuotas(c)).toBe(1)
    await expect(contrato({ fecha: sumarDias(HOY, -40), fechaLimite: sumarDias(HOY, -39) })).rejects.toThrow('no queda ninguna factura')
    await expect(contrato({ cadaMeses: null })).rejects.toThrow('cada cuánto')
    await expect(convertir(c, [id], 'factura')).rejects.toThrow('Ese paso')
  })
  it('se renueva con subida de precios, que no toca los suplidos ni lo ya hecho', async () => {
    const id = await contrato({ fechaLimite: sumarDias(HOY, 10), lineas: [linea(), suplido('30')] })
    await generarCuotas(c)
    await renovarContrato(c, id, { fin: sumarMeses(HOY, 12), subida: '3.5' })
    const d = await ver(id)
    expect(d).toMatchObject({ estado: 'activo', proxima: sumarMeses(HOY, 1), base: 10350n, suplidos: 3000n, total: 15524n })
    expect(d.desglose[0]).toMatchObject({ base: '10350' })
    expect((await suyas(id)).map((f) => f.total)).toEqual([15100n])
    await expect(renovarContrato(c, id, { fin: sumarDias(HOY, -1), subida: '0' })).rejects.toThrow('no haya pasado')
  })
  it('los listados y los estados dicen lo mismo', async () => {
    const todos = (await listarPrevios(c, { clase: 'contrato' }, 100)).cuantos
    const porEstado = await Promise.all((['borrador', 'activo', 'por_renovar', 'pausado', 'terminado'] as const).map(async (situacion) => (await listarPrevios(c, { clase: 'contrato', situacion }, 100)).cuantos))
    expect(porEstado.reduce((a, b) => a + b)).toBe(todos)
  })
})

describe('suplidos', () => {
  it('suman al total sin IVA, sin retención y sin descuento, y van a su cuenta', async () => {
    const id = await factura([linea(), suplido('24.55')], { descuento: '10', retencion: 'irpf15' })
    await emitirFactura(c, id)
    const f = (await obtenerFactura(c, id))!
    expect(f).toMatchObject({ base: 9000n, cuotaIva: 1890n, cuotaRetencion: 1350n, suplidos: 2455n, total: 11995n })
    expect(f.desglose).toHaveLength(1)
    const [a] = await asientosDeDocumento(c, id)
    const haber = Object.fromEntries(a!.apuntes.filter((x) => x.haber).map((x) => [x.cuenta.slice(0, 3), x.haber]))
    expect(haber).toEqual({ 440: 2455n, 705: 9000n, 477: 1890n })
    expect((await dibujarPdf(f)).subarray(0, 4).toString()).toBe('%PDF')
    // Devolverlo todo deja las cuentas a cero
    const r = await crearRectificativa(c, id, { motivo: 'error', porcentaje: null })
    expect(await obtenerFactura(c, r)).toMatchObject({ total: -11995n, suplidos: -2455n })
    await emitirFactura(c, r)
    const { rows } = await conEmpresa(c, (tx) => tx.execute<{ saldo: string }>(sql`select sum(p.debe - p.haber) as saldo from apuntes p where p.cuenta like '440%'`))
    expect(Number(rows[0]!.saldo)).toBe(0)
  })
  it('no valen solos ni en un tique', async () => {
    await expect(emitirFactura(c, await factura([suplido('10')]))).rejects.toThrow('algo más que suplidos')
    await expect(emitirFactura(c, await factura([linea({ precio: '10' }), suplido('10')], { clase: 'simplificada' }))).rejects.toThrow('en un ticket no')
  })
})

describe('tarifas y portes', () => {
  it('propone el precio especial, o el del catálogo con su descuento', async () => {
    const p = { tipo: 'producto', iva: 'iva21', referencia: null, descripcion: null } as const
    const uno = await crearProducto(c, { ...p, nombre: 'Uno', precio: '10' }), dos = await crearProducto(c, { ...p, nombre: 'Dos', precio: '19.99' })
    const lista = [{ id: uno, precio: '10' }, { id: dos, precio: '19.99' }]
    expect(await conTarifa(c, cliente, lista)).toEqual(lista)
    const tarifa = await guardarTarifa(c, null, { nombre: 'Mayorista', descuento: '15' })
    await ponerPrecio(c, tarifa, { productoId: uno, precio: '7' })
    await ponerPrecio(c, tarifa, { productoId: uno, precio: '7.5' })
    await editarContacto(c, cliente, { tarifaId: tarifa })
    expect((await conTarifa(c, cliente, lista)).map((x) => Number(x.precio))).toEqual([7.5, 16.99])
    await quitarTarifa(c, tarifa)
    expect((await obtenerContacto(c, cliente))!.tarifaId).toBeNull()
    expect(await conTarifa(c, cliente, lista)).toEqual(lista)
  })
  it('reparte los portes entre los tipos de IVA de los productos', () => {
    expect(repartirPortes('10', [{ iva: 'iva21', tipo: 'producto', importe: 20000n }, { iva: 'iva10', tipo: 'producto', importe: 10000n }, { iva: 'iva21', tipo: 'servicio', importe: 90000n }]))
      .toEqual([{ iva: 'iva21', tipo: 'producto', precio: '6.67' }, { iva: 'iva10', tipo: 'producto', precio: '3.33' }])
    expect(repartirPortes('10', [{ iva: 'iva10', tipo: 'servicio', importe: 100n }, { iva: 'iva21', tipo: 'suplido', importe: 100n }])).toEqual([{ iva: 'iva10', tipo: 'servicio', precio: '10' }])
  })
})
