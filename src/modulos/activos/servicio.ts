import { and, desc, eq, isNull, sql } from 'drizzle-orm'
import type { Contexto, Tx } from '@/db/conexion'
import { activos, amortizaciones, apuntes, documentosCompra, documentosVenta, empresas } from '@/db/esquema'
import { apunte, RAIZ, type ApunteNuevo } from '@/modulos/contabilidad/calculo'
import { alReves, crearAsiento, cuentaGeneral, exigirMesAbierto, type EmpresaPlan } from '@/modulos/contabilidad/servicio'
import { euros, sumar } from '@/modulos/dinero/calculo'
import { fecha as verFecha, hoy } from '@/modulos/dinero/fechas'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conPermiso } from '@/modulos/permisos/servicio'
import { t } from '@/textos'
import { esTerreno, porAmortizar, raicesActivo, ultimoMesAcabado } from './calculo'
import type { DatosActivo, DatosBaja } from './esquema'
import { FICHAS, type SinFicha } from './tipos'

type Fila = typeof activos.$inferSelect
export type Activo = Fila & { /** Todo lo amortizado, también lo de antes de usar el programa. */ amortizado: bigint; amortizadoHasta: string | null; /** El programa ya ha hecho asientos de amortización que siguen en pie. */ conAsientos: boolean }

async function leer(tx: Tx, empresaId: string, id?: string): Promise<Activo[]> {
  const filas = await tx.select().from(activos).where(and(eq(activos.empresaId, empresaId), isNull(activos.eliminadoEn), id ? eq(activos.id, id) : undefined)).orderBy(desc(activos.fechaCompra), desc(activos.creadoEn))
  if (!filas.length) return []
  const suyas = Map.groupBy(await tx.select().from(amortizaciones).where(and(eq(amortizaciones.empresaId, empresaId), isNull(amortizaciones.anuladaEn), id ? eq(amortizaciones.activoId, id) : undefined)), (x) => x.activoId)
  return filas.map((a) => {
    // Las de antes de un cambio de porcentaje ya van dentro de lo previo
    const todas = suyas.get(a.id) ?? [], despues = todas.filter((x) => !a.previoHasta || x.hasta > a.previoHasta)
    return { ...a, conAsientos: todas.length > 0, amortizado: a.previo + sumar(despues.map((x) => x.importe)), amortizadoHasta: despues.reduce<string | null>((m, x) => (!m || x.hasta > m ? x.hasta : m), a.previoHasta) }
  })
}

const empresaDe = async (tx: Tx, c: Contexto) => (await tx.select().from(empresas).where(eq(empresas.id, c.empresaId)))[0]!
/** Se bloquea mientras se cambia: dos personas a la vez no lo amortizan dos veces. */
async function bloquear(tx: Tx, c: Contexto, id: string) {
  await tx.select({ id: activos.id }).from(activos).where(and(eq(activos.empresaId, c.empresaId), eq(activos.id, id))).for('update')
  const [a] = await leer(tx, c.empresaId, id)
  if (!a) throw new NoSePuede(t('activos.noExiste'))
  return a
}
const vivo = (a: Activo) => { if (a.bajaFecha) throw new NoSePuede(t('activos.yaNoEsta')); return a }

/** Compras confirmadas con cuentas de bienes que duran años, menos lo que ya tiene ficha. */
export async function sinFicha(tx: Tx, empresaId: string): Promise<SinFicha[]> {
  const { rows } = await tx.execute<Omit<SinFicha, 'valor'> & { valor: string }>(sql`select * from (
    select d.id as "compraId", d.codigo, coalesce(d.proveedor ->> 'razonSocial', '') as proveedor, d.fecha, a.cuenta, k.nombre as "nombreCuenta",
      coalesce((select l.concepto from lineas_compra l where l.documento_id = d.id and l.cuenta = a.cuenta and l.concepto <> '' order by l.orden limit 1), '') as concepto,
      sum(a.debe - a.haber) - coalesce((select sum(v.valor) from activos v where v.compra_id = d.id and v.cuenta = a.cuenta and v.eliminado_en is null), 0) as valor
    from documentos_compra d join apuntes a on a.asiento_id = d.asiento_id join cuentas k on k.empresa_id = a.empresa_id and k.codigo = a.cuenta
    where d.empresa_id = ${empresaId} and d.estado = 'confirmado' and a.cuenta ~ '^2[012]' group by d.id, a.cuenta, k.nombre) x where valor > 0 order by fecha desc`)
  return rows.map((x) => ({ ...x, valor: BigInt(x.valor) }))
}

export type Pendiente = { id: string; nombre: string; tramos: { fecha: string; importe: bigint }[] }
const pendientes = (lista: Activo[], hasta: string): Pendiente[] => lista.filter((a) => !a.bajaFecha).map((a) => ({ id: a.id, nombre: a.nombre, tramos: porAmortizar(a, { importe: a.amortizado, hasta: a.amortizadoHasta }, hasta) })).filter((x) => x.tramos.length)

export const listarActivos = (c: Contexto) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const lista = await leer(tx, c.empresaId)
  return { lista, sinFicha: await sinFicha(tx, c.empresaId), pendientes: pendientes(lista, ultimoMesAcabado(hoy())) }
})

export const obtenerActivo = (c: Contexto, id: string) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const [a] = await leer(tx, c.empresaId, id)
  if (!a) return null
  const [compra] = a.compraId ? await tx.select({ id: documentosCompra.id, codigo: documentosCompra.codigo }).from(documentosCompra).where(eq(documentosCompra.id, a.compraId)) : []
  const [factura] = a.bajaFacturaId ? await tx.select({ id: documentosVenta.id, codigo: documentosVenta.codigo }).from(documentosVenta).where(eq(documentosVenta.id, a.bajaFacturaId)) : []
  return { ...a, compra: compra ?? null, factura: factura ?? null, tramos: pendientes([a], ultimoMesAcabado(hoy()))[0]?.tramos ?? [] }
})

/** La subcuenta de amortización y la de gasto que corresponden a la del bien. */
async function cuentasDe(tx: Tx, e: EmpresaPlan, cuenta: string) {
  const r = raicesActivo(cuenta), { rows } = await tx.execute<{ hay: boolean }>(sql`select exists (select 1 from plan_cuentas where plan = ${e.plan} and codigo = ${r.amortizacion}) as hay`)
  return { cuentaAmortizacion: await cuentaGeneral(tx, e, rows[0]!.hay ? r.amortizacion : r.general), cuentaGasto: await cuentaGeneral(tx, e, r.gasto) }
}

export const guardarActivo = (c: Contexto, id: string | null, { cuenta: pedida, ...d }: DatosActivo) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const e = await empresaDe(tx, c), antes = id ? vivo(await bloquear(tx, c, id)) : null
  if (antes?.conAsientos && (d.valor !== antes.valor || (d.tipo === 'terreno') !== !antes.cuentaAmortizacion)) throw new NoSePuede(t('activos.valorFijo'), d.valor !== antes.valor ? 'valor' : 'tipo')
  if (d.compraId) {
    const suyo = (await sinFicha(tx, c.empresaId)).find((x) => x.compraId === d.compraId && x.cuenta === (antes?.cuenta ?? pedida)), queda = (suyo?.valor ?? 0n) + (antes?.compraId === d.compraId ? antes.valor : 0n)
    if (d.valor > queda) throw new NoSePuede(t('activos.masQueCompra', { importe: euros(queda) }), 'valor')
  }
  // La cuenta es la de la compra. Sin compra, la de su clase
  const cuenta = antes?.conAsientos || (antes && antes.tipo === d.tipo) || antes?.compraId ? antes!.cuenta : pedida && d.compraId ? pedida : await cuentaGeneral(tx, e, FICHAS[d.tipo].cuenta)
  if (esTerreno(cuenta) && d.tipo !== 'terreno') throw new NoSePuede(t('activos.esTerreno'), 'tipo')
  const valores = { ...d, cuenta, ...(d.porcentaje === '0' ? { cuentaAmortizacion: null, cuentaGasto: null } : await cuentasDe(tx, e, cuenta)), actualizadoEn: new Date() }
  if (!antes) return (await tx.insert(activos).values({ empresaId: c.empresaId, ...valores }).returning({ id: activos.id }))[0]!.id
  // Un cambio de porcentaje o de valor final vale de aquí en adelante: lo ya apuntado no se toca
  const cambiaPlan = antes.conAsientos && (Number(antes.porcentaje) !== Number(d.porcentaje) || antes.residual !== d.residual)
  if (antes.conAsientos && antes.amortizado > d.valor - d.residual) throw new NoSePuede(t('errores.previo'), 'residual')
  const previo = cambiaPlan ? { previo: antes.amortizado, previoHasta: antes.amortizadoHasta } : antes.conAsientos ? { previo: antes.previo, previoHasta: antes.previoHasta, inicio: antes.inicio } : {}
  await tx.update(activos).set({ ...valores, compraId: antes.compraId, ...previo }).where(eq(activos.id, id!))
  return id!
})

/** Solo si no tiene asientos en pie. */
export const eliminarActivo = (c: Contexto, id: string) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const a = vivo(await bloquear(tx, c, id))
  if (a.conAsientos) throw new NoSePuede(t('activos.conAsientos'))
  await tx.update(activos).set({ eliminadoEn: new Date() }).where(eq(activos.id, id))
})

async function apuntar(tx: Tx, c: Contexto, a: Activo, hasta: string) {
  let n = 0
  for (const x of porAmortizar(a, { importe: a.amortizado, hasta: a.amortizadoHasta }, hasta)) {
    const asientoId = await crearAsiento(tx, c.empresaId, { fecha: x.fecha, tipo: 'amortizacion', activoId: a.id, concepto: t('activos.conceptoAmortizacion', { nombre: a.nombre, fecha: verFecha(x.fecha) }), apuntes: [...apunte(a.cuentaGasto!, 'debe', x.importe), ...apunte(a.cuentaAmortizacion!, 'haber', x.importe)] })
    await tx.insert(amortizaciones).values({ empresaId: c.empresaId, activoId: a.id, hasta: x.fecha, importe: x.importe, asientoId })
    n++
  }
  return n
}

/** Apunta lo que falte de todos los bienes, o de uno, hasta el final de un mes. */
export const amortizar = (c: Contexto, hasta: string, id?: string) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  if (hasta !== ultimoMesAcabado(hasta) || hasta > ultimoMesAcabado(hoy())) throw new NoSePuede(t('activos.mesSinAcabar'))
  let n = 0
  for (const { id: suyo } of (await leer(tx, c.empresaId, id)).filter((a) => !a.bajaFecha)) n += await apuntar(tx, c, await bloquear(tx, c, suyo), hasta)
  if (!n) throw new NoSePuede(t('activos.alDia'))
  return n
})

/** Deshace la última amortización de un bien con el asiento contrario. */
export const deshacerAmortizacion = (c: Contexto, id: string) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const a = vivo(await bloquear(tx, c, id))
  const [x] = await tx.select().from(amortizaciones).where(and(eq(amortizaciones.activoId, id), isNull(amortizaciones.anuladaEn))).orderBy(desc(amortizaciones.hasta)).limit(1)
  if (!x) throw new NoSePuede(t('activos.nadaQueDeshacer'))
  if (a.previoHasta && x.hasta <= a.previoHasta) throw new NoSePuede(t('activos.cambioDespues'))
  await crearAsiento(tx, c.empresaId, { fecha: x.hasta, tipo: 'anulacion_activo', activoId: id, anulaId: x.asientoId, concepto: t('activos.conceptoDeshacer', { nombre: a.nombre }), apuntes: await alReves(tx, x.asientoId) })
  await tx.update(amortizaciones).set({ anuladaEn: new Date() }).where(eq(amortizaciones.id, x.id))
})

/** Facturas emitidas en las que puede estar la venta de un bien. */
export const facturasDeVenta = (c: Contexto) => conPermiso(c, 'contabilidad', 'ver', async (tx) => (await tx.select({ id: documentosVenta.id, codigo: documentosVenta.codigo, fecha: documentosVenta.fecha, base: documentosVenta.base, cliente: documentosVenta.cliente }).from(documentosVenta)
  .where(and(eq(documentosVenta.empresaId, c.empresaId), eq(documentosVenta.estado, 'emitida'), sql`${documentosVenta.clase} <> 'rectificativa'`)).orderBy(desc(documentosVenta.fecha), desc(documentosVenta.emitidaEn)).limit(60)).map((x) => ({ ...x, cliente: x.cliente?.razonSocial ?? t('ventas.sinIdentificar') })))

/** De qué cuentas de ingreso se saca lo que se cobró en la factura: vender un bien no es una venta de la actividad. */
async function ingresosDe(tx: Tx, c: Contexto, facturaId: string, precio: bigint): Promise<ApunteNuevo[]> {
  const [f] = await tx.select().from(documentosVenta).where(and(eq(documentosVenta.empresaId, c.empresaId), eq(documentosVenta.id, facturaId), eq(documentosVenta.estado, 'emitida')))
  if (!f?.asientoId) throw new NoSePuede(t('ventas.noExiste'), 'donde')
  const r: ApunteNuevo[] = []
  let queda = precio
  for (const x of await tx.select().from(apuntes).where(and(eq(apuntes.asientoId, f.asientoId), sql`${apuntes.cuenta} like '7%' and ${apuntes.haber} > 0`))) { const v = x.haber < queda ? x.haber : queda; r.push(...apunte(x.cuenta, 'debe', v, x.reparto)); queda -= v }
  if (queda) throw new NoSePuede(t('activos.facturaCorta', { codigo: f.codigo!, importe: euros(precio - queda) }), 'precio')
  return r
}

/** Venta o baja: se amortiza hasta el último mes completo, salen el bien y su amortización, y la diferencia es beneficio o pérdida. */
export const darDeBaja = (c: Contexto, id: string, d: DatosBaja) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  let a = vivo(await bloquear(tx, c, id))
  if (d.fecha > hoy()) throw new NoSePuede(t('pagos.fechaFutura'), 'fecha')
  if (d.fecha < a.fechaCompra) throw new NoSePuede(t('activos.antesDeComprar'), 'fecha')
  if (a.amortizadoHasta && a.amortizadoHasta > d.fecha) throw new NoSePuede(t('activos.yaAmortizado', { fecha: verFecha(a.amortizadoHasta) }), 'fecha')
  await exigirMesAbierto(tx, c.empresaId, d.fecha)
  if (a.cuentaGasto) { await apuntar(tx, c, a, ultimoMesAcabado(d.fecha)); a = (await leer(tx, c.empresaId, id))[0]! }
  const e = await empresaDe(tx, c), r = raicesActivo(a.cuenta), diferencia = d.precio - (a.valor - a.amortizado), factura = d.motivo === 'venta' && d.donde !== 'banco' && d.donde !== 'caja' ? d.donde : null
  const entra = !d.precio ? [] : factura ? await ingresosDe(tx, c, factura, d.precio) : apunte(await cuentaGeneral(tx, e, d.donde === 'caja' ? RAIZ.caja : RAIZ.banco), 'debe', d.precio)
  const asientoId = await crearAsiento(tx, c.empresaId, {
    fecha: d.fecha, tipo: d.motivo === 'venta' ? 'venta_activo' : 'baja_activo', activoId: id, concepto: t(d.motivo === 'venta' ? 'activos.conceptoVenta' : 'activos.conceptoBaja', { nombre: a.nombre }),
    apuntes: [...(a.amortizado ? apunte(a.cuentaAmortizacion!, 'debe', a.amortizado) : []), ...entra, ...(diferencia < 0n ? apunte(await cuentaGeneral(tx, e, r.perdida), 'debe', -diferencia) : []), ...apunte(a.cuenta, 'haber', a.valor), ...(diferencia > 0n ? apunte(await cuentaGeneral(tx, e, r.beneficio), 'haber', diferencia) : [])],
  })
  await tx.update(activos).set({ bajaFecha: d.fecha, bajaMotivo: d.motivo, bajaPrecio: d.precio, bajaFacturaId: factura, bajaAsientoId: asientoId, actualizadoEn: new Date() }).where(eq(activos.id, id))
  return diferencia
})

export const deshacerBaja = (c: Contexto, id: string) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const a = await bloquear(tx, c, id)
  if (!a.bajaAsientoId) throw new NoSePuede(t('activos.nadaQueDeshacer'))
  await crearAsiento(tx, c.empresaId, { fecha: a.bajaFecha!, tipo: 'anulacion_activo', activoId: id, anulaId: a.bajaAsientoId, concepto: t('activos.conceptoDeshacer', { nombre: a.nombre }), apuntes: await alReves(tx, a.bajaAsientoId) })
  await tx.update(activos).set({ bajaFecha: null, bajaMotivo: null, bajaPrecio: null, bajaFacturaId: null, bajaAsientoId: null, actualizadoEn: new Date() }).where(eq(activos.id, id))
})

/** Bienes con amortización por apuntar hasta un día, con las cuentas de su asiento. Para el resumen del mes y el cierre del año. */
export const porAmortizarEn = async (tx: Tx, empresaId: string, hasta: string) => {
  const lista = await leer(tx, empresaId), de = new Map(lista.map((a) => [a.id, a]))
  return pendientes(lista, hasta).map((x) => ({ ...x, gasto: de.get(x.id)!.cuentaGasto!, amortizacion: de.get(x.id)!.cuentaAmortizacion! }))
}
