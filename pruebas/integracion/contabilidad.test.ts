import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bd, cerrarBd, codigoError, conEmpresa, type Contexto } from '@/db/conexion'
import { usuarios, type Rol } from '@/db/esquema'
import { esquemaContacto } from '@/modulos/contactos/esquema'
import { crearContacto } from '@/modulos/contactos/servicio'
import { esquemaGasto, esquemaPago, type EntradaGasto } from '@/modulos/compras/esquema'
import { anularPago, confirmarGasto, guardarGasto, obtenerGasto, reabrirGasto, registrarPago } from '@/modulos/compras/servicio'
import { cobrarTarjeta, guardarTarjeta, listarTarjetas, tarjetasParaPagar } from '@/modulos/compras/tarjetas'
import { esquemaAsiento, type EntradaAsiento } from '@/modulos/contabilidad/esquema'
import { balance, resultado, resumenMes, sumasSaldos } from '@/modulos/contabilidad/informes'
import { borrarPlantilla, cambiarIngreso, cuentasParaElegir, deshacerManual, guardarManual, guardarPlantilla, listarPlantillas } from '@/modulos/contabilidad/manuales'
import { cerrarMes, reabrirMes } from '@/modulos/contabilidad/meses'
import { asientosDeDocumento, cambiarCuenta, explicaciones, listarAsientos, obtenerAsiento } from '@/modulos/contabilidad/servicio'
import { finMes, hoy, inicioMes, mesAnterior, sumarDias } from '@/modulos/dinero/fechas'
import { crearEmpresa } from '@/modulos/empresas/servicio'
import { listarHistorial } from '@/modulos/historial/servicio'
import { NoSePuede, SinPermiso } from '@/modulos/permisos/calculo'
import { anadirMiembro, crearPropietario } from '@/modulos/usuarios/servicio'
import { esquemaBorrador } from '@/modulos/ventas/esquema'
import { anularCobro, emitirFactura, guardarBorrador, listarSeries, obtenerFactura, registrarCobro } from '@/modulos/ventas/servicio'

const datos = (razonSocial: string) => ({ tipo: 'sl' as const, razonSocial, nombreComercial: null, nif: 'B12345674', direccion: 'Calle Mayor 1', codigoPostal: '28013', municipio: 'Madrid', provincia: 'Madrid', email: null, telefono: null })
const contacto = (razonSocial: string, nif: string) => esquemaContacto.parse({ esCliente: 'on', esProveedor: 'on', tipo: 'empresa', razonSocial, nif, direccion: 'Calle Menor 2', codigoPostal: '28014', municipio: 'Madrid', provincia: 'Madrid' })
const codigo = (p: Promise<unknown>) => p.then(() => 'sin error', codigoError)
const HOY = hoy(), PASADO = mesAnterior(HOY), DIA = sumarDias(PASADO, 9), ANIO = Number(DIA.slice(0, 4))
let eva: string, c: Contexto, k: string, n = 0

const asiento = (apuntes: [string, string, string][], mas: Partial<EntradaAsiento> = {}) => esquemaAsiento.parse({ fecha: DIA, concepto: 'Prueba', apuntes: apuntes.map(([cuenta, debe, haber]) => ({ cuenta, debe, haber })), ...mas })
const capital = asiento([['57200000', '3000', ''], ['10000000', '', '3000']], { concepto: 'Aportación de capital' })
const gasto = async (mas: Partial<EntradaGasto> = {}, ctx = c) => {
  const id = await guardarGasto(ctx, null, esquemaGasto.parse({
    clase: 'factura', contactoId: k, numero: `N-${++n}`, fecha: DIA, vence: DIA, regimen: 'nacional', conDatos: true, retencion: null, cuotaRetencion: '', total: '121', pagadoMedio: null, empleadoId: null, pagadoFecha: null, noDuplicado: true, notas: '',
    lineas: [{ concepto: 'Cosa', cuenta: '62900000', base: '100', iva: 'iva21', cuota: '21', deduciblePct: '100', etiquetas: '' }], ...mas,
  } satisfies EntradaGasto))
  await confirmarGasto(ctx, id)
  return id
}
const factura = async (fecha = DIA) => {
  const serieId = (await listarSeries(c)).find((s) => s.clase === 'factura')!.id
  const id = await guardarBorrador(c, null, esquemaBorrador.parse({ contactoId: k, serieId, fecha, fechaOperacion: null, formaPago: 'transferencia', preciosConIva: false, retencion: null, plazos: [{ dias: 0, pct: '100' }], descuento: '', notas: '', lineas: [{ concepto: 'Curso', detalle: '', tipo: 'servicio', cantidad: '1', precio: '1000', descuento: '', tipoDescuento: 'comercial', iva: 'iva21', productoId: null }] }))
  await emitirFactura(c, id)
  return id
}
const conRol = async (rol: Rol, empresaId = c.empresaId): Promise<Contexto> => {
  const email = `contabilidad-${rol}@prueba.es`
  await anadirMiembro({ ...c, empresaId }, { nombre: rol, email, rol })
  return { usuarioId: (await bd().select().from(usuarios).where(eq(usuarios.email, email)))[0]!.id, empresaId, origen: 'web' }
}
const nueva = async (nombre: string): Promise<Contexto> => ({ usuarioId: eva, empresaId: await crearEmpresa({ usuarioId: eva, origen: 'web' }, datos(nombre)), origen: 'web' })

beforeAll(async () => {
  const [p] = await bd().select().from(usuarios).where(eq(usuarios.esPropietario, true))
  eva = p?.id ?? await crearPropietario({ nombre: 'Eva', email: 'eva@prueba.es', clave: 'una clave larga' })
  c = await nueva('Cuentas SL')
  k = await crearContacto(c, contacto('Cliente y proveedor SL', 'B12345674'))
})
afterAll(cerrarBd)

describe('asientos a mano', () => {
  it('se escribe, se cambia entero y el historial guarda cómo era', async () => {
    const id = await guardarManual(c, null, capital), antes = (await obtenerAsiento(c, id))!
    expect(antes).toMatchObject({ tipo: 'manual', concepto: 'Aportación de capital', total: 300000n, codigo: '', cerrado: false, anulado: null })
    await guardarManual(c, id, asiento([['57200000', '2000', ''], ['57000000', '1000', ''], ['10000000', '', '3000']], { concepto: 'Aportación en banco y caja' }))
    const despues = (await obtenerAsiento(c, id))!
    expect(despues).toMatchObject({ numero: antes.numero, total: 300000n })
    expect(despues.apuntes.map((a) => [a.cuenta, a.debe, a.haber])).toEqual([['57200000', 200000n, 0n], ['57000000', 100000n, 0n], ['10000000', 0n, 300000n]])
    const { filas: [h] } = await listarHistorial(c)
    expect(h).toMatchObject({ entidad: 'asientos', accion: 'cambiar', cambios: { concepto: { antes: 'Aportación de capital' }, detalle: { antes: '57200000 Debe 3.000,00; 10000000 Haber 3.000,00' } } })
    const e = (await explicaciones(c, [despues])).get(id)!
    expect(e.que).toContain('«Capital social»')
    expect(e.cuentas[2]!.texto).toContain('sube el patrimonio')
  })

  it('lo que no está bien no se guarda y dice qué falla', async () => {
    const mal = (apuntes: [string, string, string][]) => esquemaAsiento.safeParse({ fecha: DIA, concepto: 'x', apuntes: apuntes.map(([cuenta, debe, haber]) => ({ cuenta, debe, haber })) }).error?.issues.map((i) => i.path.join('.'))
    expect(mal([['57200000', '1', '1'], ['10000000', '', '-1'], ['', '1', '']])).toEqual(['apuntes.0.haber', 'apuntes.1.haber', 'apuntes.2.cuenta'])
    await expect(guardarManual(c, null, asiento([['57200000', '10', ''], ['10000000', '', '9,50']]))).rejects.toThrow('faltan 0,50 € en el Haber')
    await expect(guardarManual(c, null, asiento([['57200000', '10', ''], ['99999999', '', '10']]))).rejects.toMatchObject({ campo: 'apuntes.1.cuenta' })
    await expect(guardarManual(c, null, asiento([['57200000', '10', ''], ['10000000', '', '10']], { fecha: '1999-01-01' }))).rejects.toBeInstanceOf(NoSePuede)
    const id = await guardarManual(c, null, capital)
    await expect(guardarManual(c, id, { ...capital, fecha: `${ANIO - 1}-05-05` })).rejects.toThrow(`en ${ANIO}`)
    await deshacerManual(c, id)
  })

  it('deshacerlo apunta el contrario, una sola vez', async () => {
    const id = await guardarManual(c, null, asiento([['57000000', '50', ''], ['55100000', '', '50']])), otro = await deshacerManual(c, id)
    expect((await obtenerAsiento(c, otro))!).toMatchObject({ anula: id, fecha: DIA })
    expect((await obtenerAsiento(c, otro))!.apuntes.map((a) => [a.cuenta, a.debe, a.haber])).toEqual([['55100000', 5000n, 0n], ['57000000', 0n, 5000n]])
    for (const p of [() => deshacerManual(c, id), () => deshacerManual(c, otro), () => guardarManual(c, id, capital)]) await expect(p()).rejects.toThrow('ya está deshecho')
  })

  it('los del programa no se tocan, salvo la cuenta de ingreso de una factura', async () => {
    const f = await factura(), [a] = await asientosDeDocumento(c, f)
    await expect(guardarManual(c, a!.id, capital)).rejects.toThrow('Se corrige desde su factura')
    await expect(deshacerManual(c, a!.id)).rejects.toThrow('Se corrige desde su factura')
    await cambiarIngreso(c, a!.id, '70500000', '75900000')
    const [b] = await asientosDeDocumento(c, f)
    expect(b!.apuntes.map((x) => x.cuenta)).toEqual(['43000001', '75900000', '47700000'])
    expect((await explicaciones(c, [b!])).get(b!.id)!.cuentas[1]!.texto).toContain('Otros ingresos')
    expect((await listarHistorial(c)).filas[0]).toMatchObject({ entidad: 'apuntes', cambios: { cuenta: { antes: '70500000', despues: '75900000' } } })
    await expect(cambiarIngreso(c, a!.id, '43000001', '70000000')).rejects.toBeInstanceOf(NoSePuede)
    await cambiarIngreso(c, a!.id, '75900000', '70500000')
    // Y la base de datos lo impide aunque alguien se saltara el servicio
    for (const q of [sql`update apuntes set cuenta = '57200000' where asiento_id = ${a!.id} and cuenta = '43000001'`, sql`delete from apuntes where asiento_id = ${a!.id}`, sql`update asientos set concepto = 'x' where id = ${a!.id}`]) expect(await codigo(conEmpresa(c, (tx) => tx.execute(q)))).toBe('CU003')
    const mano = (await listarAsientos(c, { q: 'banco y caja' })).filas[0]!
    expect(await codigo(conEmpresa(c, (tx) => tx.execute(sql`delete from apuntes where asiento_id = ${mano.id} and cuenta = '57000000'`)))).toBe('CU005')
    expect(await codigo(conEmpresa(c, (tx) => tx.execute(sql`update asientos set numero = 99 where id = ${mano.id}`)))).toBe('42501')
  })

  it('plantillas y cuentas para elegir', async () => {
    await guardarPlantilla(c, { nombre: 'Nómina', concepto: 'Nómina de', apuntes: [{ cuenta: '64000000', debe: '', haber: '' }] })
    await guardarPlantilla(c, { nombre: 'Nómina', concepto: 'Nómina', apuntes: [{ cuenta: '64000000', debe: '1500', haber: '' }] })
    const [p, ...mas] = await listarPlantillas(c)
    expect([p!.concepto, p!.apuntes[0]!.debe, mas.length]).toEqual(['Nómina', '1500', 0])
    await borrarPlantilla(c, p!.id)
    expect(await listarPlantillas(c)).toEqual([])
    const todas = await cuentasParaElegir(c), de = (x: string) => todas.find((y) => y.codigo === x)
    expect(de('43000001')).toMatchObject({ nombre: 'Cliente y proveedor SL', raiz: '430' })
    expect(de('52000000')).toMatchObject({ raiz: '520' })
    await cambiarCuenta(c, '55100000', { activa: false })
    expect((await cuentasParaElegir(c)).some((x) => x.codigo === '55100000')).toBe(false)
    await cambiarCuenta(c, '55100000', { activa: true, nombre: 'Socios' })
  })

  it('un asesor mira y no escribe; un comercial no entra', async () => {
    const asesor = await conRol('asesor'), comercial = await conRol('comercial')
    expect((await resumenMes(asesor)).hay).toBe(true)
    for (const p of [() => guardarManual(asesor, null, capital), () => cerrarMes(asesor, PASADO), () => resumenMes(comercial), () => balance(comercial, HOY), () => listarTarjetas(comercial)]) await expect(p()).rejects.toBeInstanceOf(SinPermiso)
  })
})

describe('tarjetas de crédito', () => {
  it('se paga con ella, se debe al banco y después la cobra', async () => {
    const visa = await guardarTarjeta(c, null, { nombre: 'Visa' })
    await expect(guardarTarjeta(c, null, { nombre: 'vísa' })).rejects.toThrow('Ya tienes')
    const id = await gasto({ pagadoMedio: 'tarjeta', tarjetaId: visa, pagadoFecha: DIA })
    expect((await asientosDeDocumento(c, id))[1]!.apuntes.map((a) => a.cuenta)).toEqual(['41000001', '52010001'])
    const otro = await gasto(), pago = esquemaPago.parse({ fecha: DIA, importe: '21', medio: `tarjeta:${visa}` })
    await registrarPago(c, otro, pago)
    expect((await listarTarjetas(c))[0]).toMatchObject({ cuenta: '52010001', debe: 14200n })
    await cobrarTarjeta(c, visa, { fecha: DIA, importe: 12100n })
    expect((await listarTarjetas(c))[0]!.debe).toBe(2100n)
    expect((await balance(c, finMes(DIA))).pasivo.find((l) => l.id === 'pc21')).toMatchObject({ ahora: 2100n })
    const g = (await obtenerGasto(c, otro))!
    await anularPago(c, g.pagos[0]!.id)
    await reabrirGasto(c, id)
    expect((await obtenerGasto(c, id))!).toMatchObject({ estado: 'borrador', pagadoMedio: 'tarjeta', tarjetaId: visa })
    await guardarGasto(c, id, esquemaGasto.parse({ clase: 'factura', contactoId: k, numero: 'S/T', fecha: DIA, vence: null, regimen: 'nacional', conDatos: true, retencion: null, cuotaRetencion: '', total: '121', pagadoMedio: 'tarjeta', empleadoId: null, pagadoFecha: DIA, noDuplicado: true, notas: '', lineas: [{ concepto: 'Cosa', cuenta: '62900000', base: '100', iva: 'iva21', cuota: '21', deduciblePct: '100', etiquetas: '' }] }))
    await expect(confirmarGasto(c, id)).rejects.toThrow('con qué tarjeta')
    await guardarTarjeta(c, visa, { activa: false })
    expect((await tarjetasParaPagar(c)).map((x) => x.activa)).toEqual([false])
    expect(esquemaPago.safeParse({ fecha: DIA, importe: '1', medio: 'tarjeta:x' }).success).toBe(false)
  })
})

describe('meses cerrados', () => {
  it('en un mes cerrado no se crea, cambia ni anula nada, y solo lo reabre un administrador', async () => {
    const m = await nueva('Meses SL'), antes = [c, k] as const
    c = m; k = await crearContacto(c, contacto('Otro SL', 'B12345674'))
    const mano = await guardarManual(c, null, capital), f = await factura(), g = await gasto({ pagadoMedio: 'banco', pagadoFecha: DIA })
    await registrarCobro(c, f, { fecha: DIA, importe: 1000n, medio: 'banco' })
    const contable = await conRol('contable', c.empresaId)
    await expect(cerrarMes(c, HOY)).rejects.toThrow('aún no ha terminado')
    await cerrarMes(contable, PASADO)
    await expect(cerrarMes(contable, PASADO)).rejects.toThrow('ya estaba cerrado')
    const cobro = (await obtenerFactura(c, f))!.cobros[0]!.id, pago = (await obtenerGasto(c, g))!.pagos[0]!.id, a = (await asientosDeDocumento(c, f))[0]!
    for (const p of [() => guardarManual(c, null, capital), () => guardarManual(c, mano, capital), () => guardarManual(c, mano, { ...capital, fecha: HOY }), () => deshacerManual(c, mano), () => factura(), () => gasto(), () => registrarCobro(c, f, { fecha: DIA, importe: 1n, medio: 'caja' }),
      () => anularCobro(c, cobro), () => anularPago(c, pago), () => reabrirGasto(c, g), () => cambiarIngreso(c, a.id, '70500000', '70000000')]) await expect(p(), p.toString()).rejects.toThrow(/está cerrado/)
    for (const q of [sql`update asientos set concepto = 'x' where id = ${mano}`, sql`delete from apuntes where asiento_id = ${mano}`, sql`update cobros set anulado_en = now(), asiento_anulacion_id = asiento_id where id = ${cobro}`]) expect(await codigo(conEmpresa(c, (tx) => tx.execute(q)))).toBe('CU008')
    // Hoy sí se puede trabajar
    await registrarCobro(c, f, { fecha: HOY, importe: 1000n, medio: 'caja' })
    await expect(reabrirMes(contable, PASADO, 'Falta una factura')).rejects.toBeInstanceOf(SinPermiso)
    expect(await codigo(conEmpresa(contable, (tx) => tx.execute(sql`update bloqueos set reabierto_en = now(), reabierto_por = ${contable.usuarioId}, motivo = 'x'`)))).toBe('CU003')
    expect((await resumenMes(c, PASADO)).cerrado).toMatchObject({ por: 'contable' })
    await reabrirMes(c, PASADO, 'Falta una factura')
    expect((await listarHistorial(c)).filas[0]).toMatchObject({ entidad: 'bloqueos', accion: 'cambiar', cambios: { motivo: { despues: 'Falta una factura' } } })
    await gasto()
    await cerrarMes(c, PASADO);
    [c, k] = antes
  })

  it('si alguien cierra mientras otro apunta, el segundo espera', async () => {
    const m = await nueva('A la vez SL')
    const r = await Promise.allSettled([cerrarMes(m, PASADO), ...Array.from({ length: 6 }, () => guardarManual(m, null, capital))]), bien = r.slice(1).filter((x) => x.status === 'fulfilled').length
    expect(r[0]!.status).toBe('fulfilled')
    expect((await listarAsientos(m, {})).cuantos).toBe(bien)
  })
})

describe('balances y resumen', () => {
  it('el balance cuadra, compara con el año anterior y el resultado es el de pérdidas y ganancias', async () => {
    const antes = [c, k] as const
    c = await nueva('Balance SL'); k = await crearContacto(c, contacto('Cliente SL', 'B12345674'))
    const previo = `${ANIO - 1}-06-10`
    await guardarManual(c, null, { ...capital, fecha: previo })
    await guardarManual(c, null, asiento([['62100000', '400', ''], ['57200000', '', '400']], { fecha: previo }))
    await factura(); await gasto()
    const dia = finMes(DIA), b = await balance(c, dia), linea = (id: string) => [...b.activo, ...b.pasivo].find((l) => l.id === id)
    expect(linea('activo')).toMatchObject({ ahora: 383100n, antes: 260000n })
    expect(linea('pasivo')).toMatchObject({ ahora: 383100n, antes: 260000n })
    expect(linea('pn16')).toMatchObject({ ahora: -40000n, antes: 0n })
    expect(linea('pn18')).toMatchObject({ ahora: 90000n, antes: -40000n })
    expect(linea('ac21')!.cuentas).toEqual([{ codigo: '43000001', nombre: 'Cliente SL', ahora: 121000n, antes: 0n }])
    const r = await resultado(c, dia), total = r.lineas.find((l) => l.id === 'resultado')!
    expect([total.ahora, total.antes]).toEqual([90000n, DIA.slice(5, 7) >= '06' ? -40000n : 0n])
    const s = await sumasSaldos(c, `${ANIO}-01-01`, dia)
    expect(s.reduce((x, y) => x + y.saldo, 0n)).toBe(0n)
    expect(s.find((x) => x.codigo === '57200000')).toMatchObject({ debe: 0n, haber: 0n, saldo: 260000n })
    const m = await resumenMes(c, DIA)
    expect(m).toMatchObject({ mes: PASADO, ingresos: 100000n, gastos: 10000n, hay: true, terminado: true, cerrado: null, iva: 18900n })
    expect(m.enQue).toEqual([{ raiz: '629', nombre: 'Otros servicios', importe: 10000n }])
    expect(m.revision).toMatchObject({ ventas: 0, gastos: 0, sinDocumento: 1, raras: [], pendientes: 0n, ivaVentas: 0n, ivaCompras: 0n });
    [c, k] = antes
  })

  it('avisa de lo que conviene mirar antes de cerrar', async () => {
    const m = await nueva('Avisos SL')
    await guardarManual(m, null, asiento([['55500000', '', '20'], ['57000000', '20', '']]))
    await guardarManual(m, null, asiento([['47200000', '5', ''], ['57200000', '', '5']]))
    const { revision: r } = await resumenMes(m, PASADO)
    expect(r).toMatchObject({ pendientes: -2000n, ivaCompras: 500n, ivaVentas: 0n })
    expect(r.raras).toEqual([{ codigo: '57200000', nombre: expect.any(String), saldo: -500n }])
    expect((await resumenMes(m, inicioMes(HOY))).hay).toBe(false)
  })
})
