import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bd, cerrarBd, codigoError, conEmpresa, type Contexto } from '@/db/conexion'
import { usuarios } from '@/db/esquema'
import { esquemaActivo, esquemaBaja } from '@/modulos/activos/esquema'
import { amortizar, darDeBaja, deshacerAmortizacion, deshacerBaja, eliminarActivo, guardarActivo, listarActivos, obtenerActivo } from '@/modulos/activos/servicio'
import { esquemaGasto } from '@/modulos/compras/esquema'
import { confirmarGasto, guardarGasto, obtenerGasto, reabrirGasto } from '@/modulos/compras/servicio'
import { datosApertura, guardarApertura } from '@/modulos/contabilidad/apertura'
import { esquemaAsiento } from '@/modulos/contabilidad/esquema'
import { balance, resultado } from '@/modulos/contabilidad/informes'
import { deshacerManual, guardarManual } from '@/modulos/contabilidad/manuales'
import { cerrarMes } from '@/modulos/contabilidad/meses'
import { asientosDeDocumento, explicaciones, listarAsientos } from '@/modulos/contabilidad/servicio'
import { esquemaContacto } from '@/modulos/contactos/esquema'
import { crearContacto, obtenerContacto } from '@/modulos/contactos/servicio'
import { crearEmpresa } from '@/modulos/empresas/servicio'
import { borrarEtiqueta, cambiarReparto, crearGrupo, guardarEtiqueta, listarGrupos, resultadoPorEtiquetas } from '@/modulos/etiquetas/servicio'
import { NoSePuede, SinPermiso } from '@/modulos/permisos/calculo'
import { esquemaCuota, esquemaMovimiento, esquemaPrestamo } from '@/modulos/prestamos/esquema'
import { crearPrestamo, cuentasDePrestamo, deshacerCuota, deshacerMovimiento, eliminarPrestamo, listarPrestamos, moverPoliza, obtenerPrestamo, pagarCuota, pasarACorto, revisarTipo } from '@/modulos/prestamos/servicio'
import { anadirMiembro, crearPropietario } from '@/modulos/usuarios/servicio'
import { esquemaBorrador } from '@/modulos/ventas/esquema'
import { crearRectificativa, duplicarFactura, emitirFactura, guardarBorrador, listarSeries } from '@/modulos/ventas/servicio'

const datos = (razonSocial: string, tipo: 'sl' | 'autonomo' = 'sl') => ({ tipo, razonSocial, nombreComercial: null, nif: 'B12345674', direccion: 'Calle Mayor 1', codigoPostal: '28013', municipio: 'Madrid', provincia: 'Madrid', email: null, telefono: null })
const contacto = (razonSocial: string, nif: string) => esquemaContacto.parse({ esCliente: 'on', esProveedor: 'on', tipo: 'empresa', razonSocial, nif, direccion: 'Calle Menor 2', codigoPostal: '28014', municipio: 'Madrid', provincia: 'Madrid' })
const codigo = (p: Promise<unknown>) => p.then(() => 'sin error', codigoError)
let eva: string, c: Contexto, k: string, n = 0
const nueva = async (nombre: string): Promise<Contexto> => ({ usuarioId: eva, empresaId: await crearEmpresa({ usuarioId: eva, origen: 'web' }, datos(nombre)), origen: 'web' })
const cuentas = async (id: string, ctx = c) => (await asientosDeDocumento(ctx, id)).map((a) => [a.tipo, a.fecha, ...a.apuntes.map((x) => `${x.cuenta} ${x.debe ? 'D' : 'H'} ${x.debe || x.haber}`)])
const asiento = (fecha: string, apuntes: [string, string, string][]) => esquemaAsiento.parse({ fecha, concepto: 'Prueba', apuntes: apuntes.map(([cuenta, debe, haber]) => ({ cuenta, debe, haber })) })
const gasto = async (lineas: { cuenta: string; base: string; cuota: string; reparto?: { etiqueta: string; pct: string }[]; deduciblePct?: string }[], fecha = '2026-01-05', ctx = c, contactoId = k) => {
  const id = await guardarGasto(ctx, null, esquemaGasto.parse({ clase: 'factura', contactoId, numero: `P-${++n}`, fecha, vence: null, regimen: 'nacional', conDatos: true, retencion: null, cuotaRetencion: '', total: String(lineas.reduce((s, l) => s + Number(l.base) + Number(l.cuota), 0)), pagadoMedio: null, empleadoId: null, pagadoFecha: null, noDuplicado: true, notas: '', lineas: lineas.map((l) => ({ concepto: 'Cosa', iva: 'iva21', deduciblePct: '100', ...l })) }))
  await confirmarGasto(ctx, id)
  return id
}
const factura = async (fecha: string, lineas: { precio: string; tipo?: 'producto' | 'servicio'; reparto?: { etiqueta: string; pct: string }[] }[], descuento = '') => {
  const serieId = (await listarSeries(c)).find((s) => s.clase === 'factura')!.id
  const id = await guardarBorrador(c, null, esquemaBorrador.parse({ contactoId: k, serieId, fecha, fechaOperacion: null, formaPago: 'transferencia', preciosConIva: false, retencion: null, plazos: [{ dias: 0, pct: '100' }], descuento, notas: '', lineas: lineas.map((l) => ({ concepto: 'Algo', tipo: 'servicio', cantidad: '1', descuento: '', tipoDescuento: null, iva: 'iva21', productoId: null, ...l })) }))
  await emitirFactura(c, id)
  return id
}
const ficha = (x: Record<string, string> = {}) => esquemaActivo.parse({ nombre: 'Tostadora', tipo: 'maquinaria', valor: '1200', fechaCompra: '2025-06-20', inicio: '2025-07-01', vida: '4', ...x })

beforeAll(async () => {
  const [p] = await bd().select().from(usuarios).where(eq(usuarios.esPropietario, true))
  eva = p?.id ?? await crearPropietario({ nombre: 'Eva', email: 'eva@prueba.es', clave: 'una clave larga' })
  c = await nueva('Patrimonio SL')
  k = await crearContacto(c, contacto('Máquinas Ruiz SL', 'B12345674'))
})
afterAll(cerrarBd)

describe('activos', () => {
  it('compra, ficha y amortización por años: 1.200 € en 4 años desde el 1 de julio son 150 € el primero', async () => {
    const compraId = await gasto([{ cuenta: '21300000', base: '1000', cuota: '210', deduciblePct: '4.76' }, { cuenta: '62900000', base: '10', cuota: '2.1' }])
    const { sinFicha: [s] } = await listarActivos(c)
    // El IVA que no se descuenta forma parte de lo que ha costado
    expect(s).toMatchObject({ compraId, cuenta: '21300000', proveedor: 'Máquinas Ruiz SL', concepto: 'Cosa', valor: 120000n })
    await expect(guardarActivo(c, null, ficha({ compraId, cuenta: '21300000', valor: '1200.01' }))).rejects.toThrow('1.200,00')
    const id = await guardarActivo(c, null, ficha({ compraId, cuenta: '21300000' }))
    expect((await listarActivos(c)).sinFicha).toEqual([])
    await expect(reabrirGasto(c, compraId)).rejects.toThrow('Tostadora')
    expect(await amortizar(c, '2025-12-31', id)).toBe(1)
    expect(await cuentas(id)).toEqual([['amortizacion', '2025-12-31', '68100000 D 15000', '28130000 H 15000']])
    await expect(amortizar(c, '2025-12-31', id)).rejects.toThrow(NoSePuede)
    await expect(amortizar(c, '2025-12-30', id)).rejects.toThrow(NoSePuede)
    // Después, mes a mes o de golpe: el total es el mismo, y cada año lleva su asiento
    await amortizar(c, '2026-01-31', id)
    expect((await obtenerActivo(c, id))!.amortizado).toBe(17500n)
    const e = await explicaciones(c, await asientosDeDocumento(c, id))
    expect([...e.values()][0]!.que).toContain('Tostadora ha perdido 150,00 €')
  })

  it('cambiar los años vale de aquí en adelante, y deshacer vuelve atrás', async () => {
    const id = await guardarActivo(c, null, ficha({ nombre: 'Horno', valor: '2400' }))
    await amortizar(c, '2025-12-31', id)
    await expect(guardarActivo(c, id, ficha({ valor: '2500' }))).rejects.toThrow('amortizaciones')
    await expect(eliminarActivo(c, id)).rejects.toThrow(NoSePuede)
    await guardarActivo(c, id, ficha({ nombre: 'Horno', valor: '2400', vida: '10', modo: 'porcentaje' }))
    await expect(deshacerAmortizacion(c, id)).rejects.toThrow('cambiaste')
    await amortizar(c, '2026-06-30', id)
    // 300 € de 2025 y, desde enero, 240 € al año
    expect((await obtenerActivo(c, id))!).toMatchObject({ amortizado: 42000n, previo: 30000n, previoHasta: '2025-12-31', amortizadoHasta: '2026-06-30' })
    await deshacerAmortizacion(c, id)
    expect((await obtenerActivo(c, id))!.amortizado).toBe(30000n)
    const a = await asientosDeDocumento(c, id)
    expect(a.map((x) => x.tipo)).toEqual(['amortizacion', 'amortizacion', 'anulacion_activo'])
    expect(a[1]!.anulado).toBe(a[2]!.id)
  })

  it('se vende con su factura: no cuenta como venta de la actividad, y el resultado sale solo', async () => {
    const id = await guardarActivo(c, null, ficha({ nombre: 'Molino' })), f = await factura('2026-03-10', [{ precio: '900' }])
    await expect(darDeBaja(c, id, esquemaBaja.parse({ motivo: 'venta', fecha: '2026-03-10', precio: '901', donde: f }))).rejects.toThrow('900,00')
    expect(await darDeBaja(c, id, esquemaBaja.parse({ motivo: 'venta', fecha: '2026-03-10', precio: '900', donde: f }))).toBe(-10000n)
    // De julio a febrero son 8 meses: 200 €
    expect(await cuentas(id)).toEqual([
      ['amortizacion', '2025-12-31', '68100000 D 15000', '28130000 H 15000'], ['amortizacion', '2026-02-28', '68100000 D 5000', '28130000 H 5000'],
      ['venta_activo', '2026-03-10', '28130000 D 20000', '70500000 D 90000', '67100000 D 10000', '21300000 H 120000'],
    ])
    await expect(amortizar(c, '2026-06-30', id)).rejects.toThrow(NoSePuede)
    await expect(guardarActivo(c, id, ficha())).rejects.toThrow('ya no está')
    await deshacerBaja(c, id)
    expect(await obtenerActivo(c, id)).toMatchObject({ bajaFecha: null, amortizado: 20000n })
    expect(await darDeBaja(c, id, esquemaBaja.parse({ motivo: 'venta', fecha: '2026-03-31', precio: '1100' }))).toBe(12500n)
    expect((await cuentas(id)).at(-1)).toEqual(['venta_activo', '2026-03-31', '28130000 D 22500', '57200000 D 110000', '21300000 H 120000', '77100000 H 12500'])
  })

  it('lo que se tira deja como pérdida lo que aún valía; un terreno no se amortiza', async () => {
    const id = await guardarActivo(c, null, ficha({ nombre: 'Programa', tipo: 'programas', valor: '600', vida: '3', fechaCompra: '2025-01-01', inicio: '2025-01-01' }))
    await darDeBaja(c, id, esquemaBaja.parse({ motivo: 'baja', fecha: '2025-12-31' }))
    expect(await cuentas(id)).toEqual([['amortizacion', '2025-12-31', '68000000 D 20000', '28060000 H 20000'], ['baja_activo', '2025-12-31', '28060000 D 20000', '67000000 D 40000', '20600000 H 60000']])
    const t = await guardarActivo(c, null, ficha({ nombre: 'Solar', tipo: 'terreno', vida: '' }))
    await expect(amortizar(c, '2025-12-31', t)).rejects.toThrow(NoSePuede)
    await darDeBaja(c, t, esquemaBaja.parse({ motivo: 'venta', fecha: '2026-01-15', precio: '1200' }))
    expect((await cuentas(t))[0]).toEqual(['venta_activo', '2026-01-15', '57200000 D 120000', '21000000 H 120000'])
  })

  it('lo que ya venía amortizado sigue donde estaba; dos personas a la vez no lo apuntan dos veces', async () => {
    const id = await guardarActivo(c, null, ficha({ nombre: 'Furgoneta', tipo: 'vehiculo', valor: '12000', vida: '10', fechaCompra: '2020-01-01', inicio: '2020-01-01', previo: '6000', previoHasta: '2024-12-31' }))
    const r = await Promise.allSettled([amortizar(c, '2025-12-31', id), amortizar(c, '2025-12-31', id)])
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
    expect((await obtenerActivo(c, id))!.amortizado).toBe(720000n)
  })

  it('en un mes cerrado no se amortiza, y quien solo consulta no toca nada', async () => {
    const d = await nueva('Cerrada SL'), id = await guardarActivo(d, null, ficha())
    await guardarManual(d, null, asiento('2025-12-10', [['57200000', '10', ''], ['10000000', '', '10']]))
    await cerrarMes(d, '2025-12-01')
    await expect(amortizar(d, '2025-12-31', id)).rejects.toThrow('cerrado')
    await anadirMiembro(d, { nombre: 'Asesor', email: 'asesor-patrimonio@prueba.es', rol: 'asesor' })
    const a = { ...d, usuarioId: (await bd().select().from(usuarios).where(eq(usuarios.email, 'asesor-patrimonio@prueba.es')))[0]!.id }
    expect((await listarActivos(a)).lista).toHaveLength(1)
    await expect(guardarActivo(a, null, ficha())).rejects.toThrow(SinPermiso)
    expect((await listarActivos({ ...c, empresaId: d.empresaId })).lista[0]!.nombre).toBe('Tostadora')
  })
})

const prestamo = (x: Record<string, string> = {}) => esquemaPrestamo.parse({ clase: 'prestamo', nombre: 'Préstamo furgoneta', importe: '10000', fecha: '2025-01-15', tipoInteres: '6', cuotas: '24', primera: '2025-02-15', cada: '1', ...x })
const pagar = async (id: string, fecha: string, x: Partial<{ capital: string; interes: string }> = {}) => { const p = (await obtenerPrestamo(c, id))!.proxima!, e = (v: bigint) => (Number(v) / 100).toFixed(2); return pagarCuota(c, id, esquemaCuota.parse({ fecha, capital: e(p.capital), interes: e(p.interes), ...x })) }

describe('préstamos', () => {
  it('entra el dinero separado en corto y largo, y cada cuota baja la deuda', async () => {
    const id = await crearPrestamo(c, prestamo({ comision: '100' })), p = (await obtenerPrestamo(c, id))!
    expect(p.cuotas).toHaveLength(24)
    expect(p.cuotas[0]).toMatchObject({ interes: 5000n, capital: 39321n, fecha: '2025-02-15' })
    const corto = p.saldoCorto
    expect(p.saldoCorto + p.saldoLargo).toBe(1000000n)
    expect(corto).toBe(p.cuotas.slice(0, 12).reduce((s, x) => s + x.capital, 0n))
    expect((await cuentas(id))[0]).toEqual(['prestamo', '2025-01-15', '62600000 D 10000', '57200000 D 990000', `${p.cuentaCorto} H ${corto}`, `${p.cuentaLargo} H ${1000000n - corto}`])
    await pagar(id, '2025-02-15')
    expect((await cuentas(id)).at(-1)).toEqual(['cuota', '2025-02-15', `${p.cuentaCorto} D 39321`, '66200000 D 5000', '57200000 H 44321'])
    await deshacerCuota(c, id)
    expect((await obtenerPrestamo(c, id))!).toMatchObject({ pendiente: 1000000n, saldoCorto: corto })
    await expect(eliminarPrestamo(c, id)).resolves.toBeUndefined()
    expect((await listarPrestamos(c)).some((x) => x.id === id)).toBe(false)
  })

  it('devolver capital de más o cambiar el interés vuelve a calcular lo que queda', async () => {
    const id = await crearPrestamo(c, prestamo())
    await pagar(id, '2025-02-15', { capital: '2000' })
    let p = (await obtenerPrestamo(c, id))!
    expect(p.pendiente).toBe(800000n); expect(p.cuotas).toHaveLength(24); expect(p.cuotas.at(-1)!.queda).toBe(0n)
    expect(p.proxima).toMatchObject({ numero: 2, interes: 4000n, fecha: '2025-03-15' })
    await revisarTipo(c, id, { tipoInteres: '3', desde: '2025-06-01' })
    p = (await obtenerPrestamo(c, id))!
    expect(p.cuotas.slice(1, 4).every((x) => Number(x.tipoInteres) === 6)).toBe(true)
    expect(Number(p.cuotas[4]!.tipoInteres)).toBe(3); expect(p.cuotas.at(-1)).toMatchObject({ queda: 0n, fecha: '2027-01-15' })
    await expect(pagar(id, '2025-03-15', { capital: '9000' })).rejects.toThrow('8.000,00')
    await expect(eliminarPrestamo(c, id)).rejects.toThrow('Deshazlos')
    // Lo que vence en un año pasa de largo a corto, y solo una vez
    const antes = p.saldoCorto
    await pasarACorto(c, '2025-12-31', id)
    p = (await obtenerPrestamo(c, id))!
    expect(p.saldoCorto).toBeGreaterThan(antes); expect(p.saldoCorto + p.saldoLargo).toBe(800000n)
    expect(p.saldoCorto).toBe(p.cuotas.filter((x) => !x.asientoId && x.fecha <= '2026-12-31').reduce((s, x) => s + x.capital, 0n))
    await expect(pasarACorto(c, '2025-12-31', id)).rejects.toThrow(NoSePuede)
    // Con todo devuelto no quedan cuotas
    await pagar(id, '2026-01-20', { capital: '8000', interes: '0' })
    expect((await obtenerPrestamo(c, id))!).toMatchObject({ pendiente: 0n, proxima: null, saldoCorto: 0n, saldoLargo: 0n })
  })

  it('una cuota pagada no se toca, tampoco desde la base de datos', async () => {
    const id = await crearPrestamo(c, prestamo({ nombre: 'Otro', cuotas: '3' }))
    await pagar(id, '2025-02-15')
    expect(await codigo(conEmpresa(c, (tx) => tx.execute(sql`update cuotas set capital = capital + 1 where prestamo_id = ${id} and numero = 1`)))).toBe('CU003')
    expect(await codigo(conEmpresa(c, (tx) => tx.execute(sql`update prestamos set cuenta_corto = '52000000' where id = ${id}`)))).toBe('CU003')
  })

  it('póliza: se saca y se devuelve hasta el límite, y cada movimiento se deshace', async () => {
    const id = await crearPrestamo(c, esquemaPrestamo.parse({ clase: 'poliza', nombre: 'Póliza', importe: '5000', fecha: '2025-01-01', vence: '2025-12-31', tipoInteres: '5' }))
    const mover = (que: string, importe: string) => moverPoliza(c, id, esquemaMovimiento.parse({ que, fecha: '2025-03-01', importe }))
    await mover('disponer', '3000')
    await expect(mover('disponer', '2000.01')).rejects.toThrow('2.000,00')
    const intereses = await mover('intereses', '12.50'); await mover('devolver', '1000')
    await expect(mover('devolver', '2000.01')).rejects.toThrow('2.000,00')
    await deshacerMovimiento(c, id, intereses)
    await expect(deshacerMovimiento(c, id, intereses)).rejects.toThrow(NoSePuede)
    const p = (await obtenerPrestamo(c, id))!
    expect(p.pendiente).toBe(200000n); expect(p.cuentaCorto).toMatch(/^5201/)
    expect(p.movimientos.map((x) => [x.importe, x.anulado])).toEqual([[100000n, false], [1250n, true], [300000n, false]])
  })
})

describe('etiquetas', () => {
  let centro: string, playa: string, obra: string
  beforeAll(async () => {
    await crearGrupo(c, { nombre: 'Tienda', etiquetas: ['Centro', 'Playa'] }); await crearGrupo(c, { nombre: 'Proyecto', etiquetas: ['Obra'] })
    const [a, b] = await listarGrupos(c); [centro, playa] = a!.etiquetas.map((x) => x.id) as [string, string]; obra = b!.etiquetas[0]!.id
  })

  it('un gasto se reparte y cada reparto va en su apunte', async () => {
    const id = await gasto([{ cuenta: '62100000', base: '1000', cuota: '210', reparto: [{ etiqueta: centro, pct: '60' }, { etiqueta: playa, pct: '40' }, { etiqueta: obra, pct: '100' }] }, { cuenta: '62100000', base: '100', cuota: '21' }, { cuenta: '62100000', base: '50', cuota: '10.5' }], '2026-05-10')
    const [a] = await asientosDeDocumento(c, id)
    expect(a!.apuntes.filter((x) => x.cuenta === '62100000').map((x) => [x.debe, x.reparto.length])).toEqual([[100000n, 3], [15000n, 0]])
    const [tienda, proyecto] = await resultadoPorEtiquetas(c, '2026-05-01', '2026-05-31')
    expect(tienda!.filas.map((x) => [x.nombre, x.gastos])).toEqual([['Centro', 60000n], ['Playa', 40000n]]); expect(tienda!.sinEtiqueta.gastos).toBe(15000n)
    expect(proyecto!.filas[0]!.gastos).toBe(100000n)
    // Al corregirlo, el asiento contrario lleva las mismas etiquetas: todo vuelve a cero
    await reabrirGasto(c, id)
    expect((await resultadoPorEtiquetas(c, '2026-05-01', '2026-05-31'))[0]!.filas.map((x) => x.gastos)).toEqual([0n, 0n])
    expect((await obtenerGasto(c, id))!.lineas[0]!.reparto).toHaveLength(3)
    await confirmarGasto(c, id)
  })

  it('una factura con descuento y dos tiendas reparte el ingreso sin perder un céntimo', async () => {
    const de = (etiqueta: string) => [{ etiqueta, pct: '100' }]
    const id = await factura('2026-06-01', [{ precio: '100', reparto: de(centro) }, { precio: '50.55', reparto: de(playa) }, { precio: '33.33' }, { precio: '20', tipo: 'producto', reparto: de(centro) }], '10')
    const [a] = await asientosDeDocumento(c, id), ingresos = a!.apuntes.filter((x) => /^7/.test(x.cuenta))
    expect(ingresos).toHaveLength(4)
    expect(ingresos.reduce((s, x) => s + x.haber, 0n)).toBe(18349n)
    expect((await duplicarFactura(c, id)).lineas[0]!.reparto).toEqual(de(centro))
    // Una rectificativa por error copia también las etiquetas
    await emitirFactura(c, await crearRectificativa(c, id, { motivo: 'error', porcentaje: null } as never))
    expect((await resultadoPorEtiquetas(c, '2026-06-01', '2026-06-30'))[0]!.filas.map((x) => x.ingresos)).toEqual([10800n, 4549n])
  })

  it('después de emitir se cambian las etiquetas, y ninguna cifra', async () => {
    const id = await factura('2026-07-01', [{ precio: '100' }]), [a] = await asientosDeDocumento(c, id), x = a!.apuntes.find((y) => /^7/.test(y.cuenta))!
    await expect(cambiarReparto(c, x.id, [{ etiqueta: centro, pct: '60' }])).rejects.toThrow('«Tienda»')
    await cambiarReparto(c, x.id, [{ etiqueta: centro, pct: '33.33' }, { etiqueta: playa, pct: '66.67' }])
    expect((await resultadoPorEtiquetas(c, '2026-07-01', '2026-07-31'))[0]!.filas.map((y) => y.ingresos)).toEqual([3333n, 6667n])
    expect(await codigo(conEmpresa(c, (tx) => tx.execute(sql`update apuntes set reparto = ${JSON.stringify([{ etiqueta: centro, pct: '60' }])}::jsonb where id = ${x.id}`)))).toBe('CU009')
    expect(await codigo(conEmpresa(c, (tx) => tx.execute(sql`update apuntes set haber = haber + 1 where id = ${x.id}`)))).toBe('42501')
  })

  it('una usada se desactiva pero no se borra, y las de otra empresa no valen', async () => {
    await expect(borrarEtiqueta(c, centro)).rejects.toThrow(NoSePuede)
    const [g] = await listarGrupos(c)
    await guardarEtiqueta(c, g!.id, centro, { activa: false })
    await expect(guardarEtiqueta(c, g!.id, null, { nombre: 'Playa' })).rejects.toThrow('Ya hay')
    const d = await nueva('Ajena SL'); await crearGrupo(d, { nombre: 'Tienda', etiquetas: ['Suya'] })
    const suya = (await listarGrupos(d))[0]!.etiquetas[0]!.id
    await expect(gasto([{ cuenta: '62100000', base: '10', cuota: '2.1', reparto: [{ etiqueta: suya, pct: '100' }] }])).rejects.toThrow('ya no existe')
  })

  it('al cambiar un asiento a mano, cada cuenta conserva las suyas', async () => {
    const id = await guardarManual(c, null, asiento('2026-08-01', [['62600000', '12', ''], ['57200000', '', '12']])), a = (await listarAsientos(c, { desde: '2026-08-01', hasta: '2026-08-01' })).filas[0]!
    await cambiarReparto(c, a.apuntes[0]!.id, [{ etiqueta: playa, pct: '100' }])
    await guardarManual(c, id, asiento('2026-08-01', [['62600000', '15', ''], ['57200000', '', '15']]))
    expect((await resultadoPorEtiquetas(c, '2026-08-01', '2026-08-31'))[0]!.filas.find((x) => x.id === playa)!.gastos).toBe(1500n)
  })
})

describe('saldos iniciales', () => {
  const saldos = asiento('2026-01-01', [['57200000', '5000', ''], ['43000001', '1210', ''], ['21300000', '1200', ''], ['28130000', '', '300'], ['17000001', '', '4000'], ['10000000', '', '3000'], ['12000000', '', '110']])
  const nombres = { 43000001: 'Máquinas Ruiz SL', 17000001: 'Préstamo del banco' }

  it('abren las cuentas que faltan, enlazan al cliente y dejan el balance cuadrado', async () => {
    const d = await nueva('Con pasado SL'), cliente = await crearContacto(d, contacto('Maquinas ruiz sl', 'B12345674'))
    const id = await guardarApertura(d, saldos, nombres), a = (await datosApertura(d)).asiento!
    expect(a).toMatchObject({ id, tipo: 'apertura', total: 741000n })
    expect((await obtenerContacto(d, cliente))!.cuentaCliente).toBe('43000001')
    // El siguiente cliente estrena otra
    const otro = await crearContacto(d, contacto('Otro SL', 'A58818501')), serie = (await listarSeries(d)).find((s) => s.clase === 'factura')!.id
    await emitirFactura(d, await guardarBorrador(d, null, esquemaBorrador.parse({ contactoId: otro, serieId: serie, fecha: '2026-02-01', fechaOperacion: null, formaPago: 'transferencia', preciosConIva: false, retencion: null, plazos: [{ dias: 0, pct: '100' }], descuento: '', notas: '', lineas: [{ concepto: 'X', tipo: 'servicio', cantidad: '1', precio: '100', descuento: '', iva: 'iva21', productoId: null }] })))
    expect((await obtenerContacto(d, otro))!.cuentaCliente).toBe('43000002')
    const b = await balance(d, '2026-12-31')
    expect(b.activo[0]!.ahora).toBe(b.pasivo[0]!.ahora); expect(b.activo[0]!.ahora).toBe(741000n - 30000n + 12100n)
    expect((await resultado(d, '2026-12-31')).lineas.at(-1)!.ahora).toBe(10000n)
    // Se cambian enteros, y el préstamo que venía de antes usa su cuenta
    await guardarApertura(d, { ...saldos, apuntes: saldos.apuntes.map((x) => (x.cuenta === '57200000' ? { ...x, debe: 490000n } : x.cuenta === '12000000' ? { ...x, haber: 1000n } : x)) }, nombres)
    expect((await datosApertura(d)).asiento).toMatchObject({ id, total: 731000n })
    expect(await cuentasDePrestamo(d)).toEqual([{ codigo: '17000001', nombre: 'Préstamo del banco', saldo: 400000n }])
    const viejo = (x: Record<string, string>) => esquemaPrestamo.parse({ clase: 'prestamo', nombre: 'Viejo', yaEstaba: 'on', cuentaLargo: '17000001', importe: '4000', fecha: '2026-01-01', tipoInteres: '4', cuotas: '36', primera: '2026-01-31', cada: '1', ...x })
    await expect(crearPrestamo(d, viejo({ importe: '3999' }))).rejects.toThrow('4.000,00')
    const p = await crearPrestamo(d, viejo({}))
    expect(await asientosDeDocumento(d, p)).toEqual([])
    expect((await obtenerPrestamo(d, p))!).toMatchObject({ saldoLargo: 400000n, saldoCorto: 0n, pendiente: 400000n })
  })

  it('no se pisan con asientos anteriores, no cuadrados no se guardan, y solo hay unos', async () => {
    const d = await nueva('Empezada SL')
    await guardarManual(d, null, asiento('2024-12-15', [['57200000', '10', ''], ['10000000', '', '10']]))
    await expect(guardarApertura(d, saldos, nombres)).rejects.toThrow('15/12/2024')
    const e = await nueva('Limpia SL')
    await expect(guardarApertura(e, { ...saldos, apuntes: saldos.apuntes.slice(1) }, nombres)).rejects.toThrow('faltan')
    const id = await guardarApertura(e, saldos, nombres)
    expect(await guardarApertura(e, saldos, nombres)).toBe(id)
    await deshacerManual(e, id)
    expect((await datosApertura(e)).hecha).toBeNull()
    expect((await balance(e, '2026-01-31')).activo[0]!.ahora).toBe(0n)
    expect(await guardarApertura(e, saldos, nombres)).not.toBe(id)
  })
})
