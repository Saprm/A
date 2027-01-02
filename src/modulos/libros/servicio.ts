import { and, asc, between, eq, inArray, isNull, sql } from 'drizzle-orm'
import type { Contexto, Tx } from '@/db/conexion'
import { activos, amortizaciones, contactos, cuentas, documentosCompra, documentosVenta, empleados, empresas, lineasCompra, lineasVenta, provisiones, tramos } from '@/db/esquema'
import { deducibleDe } from '@/modulos/compras/calculo'
import { esquemaAsiento } from '@/modulos/contabilidad/esquema'
import { deshacerManual, guardarManual } from '@/modulos/contabilidad/manuales'
import { subcuenta } from '@/modulos/contabilidad/calculo'
import { EN_PIE, exigirMesAbierto } from '@/modulos/contabilidad/servicio'
import { aEuros, D, paraEditar, repartir, sumar } from '@/modulos/dinero/calculo'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conPermiso } from '@/modulos/permisos/servicio'
import { t } from '@/textos'
import { conceptoGasto, conceptoIngreso, cuenta as cuentaComo, type ConceptoLibro, type FilaLibro } from './calculo'
import type { DatosIngreso, DatosProvision } from './esquema'

type Cuales = { desde: string; hasta: string } | { id: string }
const pct = (v: string) => new D(v).toString()
const importeDe = (concepto: ConceptoLibro, v: bigint) => (cuentaComo(concepto) ? v : 0n)

/** Ingresos y gastos que no salen de ninguna factura: cuotas de préstamos, amortizaciones y lo apuntado a mano. La venta o la pérdida de un bien no es de la actividad (67 y 77). */
async function sueltos(tx: Tx, empresaId: string, { desde, hasta }: { desde: string; hasta: string }, grupo: '6' | '7'): Promise<FilaLibro[]> {
  const { rows } = await tx.execute<{ id: string; numero: number; fecha: string; tipo: string; concepto: string; cuenta: string; nombre: string; importe: string; activo: string | null; prestamo: string | null }>(sql`select s.id, s.numero, s.fecha, s.tipo, s.concepto, a.cuenta, k.nombre, sum(case when ${grupo} = '6' then a.debe - a.haber else a.haber - a.debe end) as importe, s.activo_id as activo, s.prestamo_id as prestamo
    from asientos s join apuntes a on a.asiento_id = s.id join cuentas k on k.empresa_id = a.empresa_id and k.codigo = a.cuenta
    where s.empresa_id = ${empresaId} and s.fecha between ${desde} and ${hasta} and s.documento_id is null and s.compra_id is null and s.tipo not in ('apertura', 'impuesto', 'regularizacion', 'cierre', 'reapertura', 'cambio_modo')
      and ${EN_PIE} and left(a.cuenta, 1) = ${grupo} and a.cuenta !~ '^(67[0-5]|77)' group by s.id, a.cuenta, k.nombre order by s.fecha, s.numero`)
  return rows.filter((x) => x.importe !== '0').map((x): FilaLibro => {
    const concepto = grupo === '7' ? conceptoIngreso(x.cuenta) : x.nombre === t('libros.cuotaAutonomo') ? 'cuotaAutonomo' : conceptoGasto(x.cuenta), v = BigInt(x.importe)
    return { id: `${x.id}-${x.cuenta}`, href: x.activo ? `contabilidad/activos/${x.activo}` : x.prestamo ? `contabilidad/prestamos/${x.prestamo}` : null, numero: t('libros.apunte', { n: x.numero }), suyo: null, fecha: x.fecha, fechaOperacion: null, nombre: null, nif: null, concepto, detalle: x.concepto, base: v, pct: null, cuota: 0n, recargo: 0n, retencionPct: null, retencion: 0n, importe: importeDe(concepto, v), ...(x.tipo === 'manual' && grupo === '7' ? { quitar: true } : {}) }
  })
}

/** Facturas emitidas, una fila por cada tipo de IVA, y los demás ingresos. */
async function ingresos(tx: Tx, empresaId: string, q: Cuales): Promise<FilaLibro[]> {
  const d = documentosVenta, docs = await tx.select({ id: d.id, codigo: d.codigo, fecha: d.fecha, fechaOperacion: d.fechaOperacion, cliente: d.cliente, desglose: d.desglose, retencionPct: d.retencionPct, retencion: d.cuotaRetencion, clase: d.clase, bien: sql<boolean>`exists (select 1 from ${activos} where ${activos.bajaFacturaId} = ${d.id} and ${activos.eliminadoEn} is null)` })
    .from(d).where(and(eq(d.empresaId, empresaId), eq(d.estado, 'emitida'), 'id' in q ? eq(d.id, q.id) : between(d.fecha, q.desde, q.hasta))).orderBy(asc(d.fecha), asc(d.codigo))
  const facturas = docs.flatMap((x) => {
    const grupos = x.desglose ?? [], retenido = repartir(x.retencion, grupos.map((g) => BigInt(g.base)))
    return grupos.map((g, i): FilaLibro => {
      const concepto = x.bien ? 'noIngreso' as const : 'explotacion' as const, base = BigInt(g.base)
      return { id: `${x.id}-${i}`, href: `ventas/facturas/${x.id}`, numero: x.codigo!, suyo: null, fecha: x.fecha, fechaOperacion: x.fechaOperacion, nombre: x.cliente?.razonSocial ?? null, nif: x.cliente?.nif ?? null, concepto, detalle: t(`clases.${x.clase}`), base, pct: g.mencion ? null : pct(g.pct), cuota: BigInt(g.cuota), recargo: BigInt(g.recargo ?? 0), retencionPct: x.retencion ? pct(x.retencionPct) : null, retencion: retenido[i]!, importe: importeDe(concepto, base) }
    })
  })
  return 'id' in q ? facturas : [...facturas, ...await sueltos(tx, empresaId, q, '7')]
}

/** Gastos confirmados, una fila por cada tipo de IVA y concepto, y los que no llevan factura. El IVA que no se descuenta es más gasto. */
async function gastos(tx: Tx, empresaId: string, q: Cuales): Promise<FilaLibro[]> {
  const d = documentosCompra, docs = await tx.select({ id: d.id, codigo: d.codigo, clase: d.clase, numero: d.numero, fecha: d.fecha, proveedor: d.proveedor, retencionPct: d.retencionPct, retencion: d.cuotaRetencion, empleado: empleados.nombre, tipo: empleados.tipo })
    .from(d).leftJoin(empleados, eq(empleados.id, d.empleadoId)).where(and(eq(d.empresaId, empresaId), eq(d.estado, 'confirmado'), 'id' in q ? eq(d.id, q.id) : between(d.fecha, q.desde, q.hasta))).orderBy(asc(d.fecha), asc(d.codigo))
  const ids = docs.map((x) => x.id), lineas = ids.length ? Map.groupBy(await tx.select({ documentoId: lineasCompra.documentoId, concepto: lineasCompra.concepto, cuenta: lineasCompra.cuenta, nombre: cuentas.nombre, base: lineasCompra.base, cuota: lineasCompra.cuota, ivaPct: lineasCompra.ivaPct, iva: lineasCompra.iva, deduciblePct: lineasCompra.deduciblePct })
    .from(lineasCompra).innerJoin(cuentas, and(eq(cuentas.empresaId, lineasCompra.empresaId), eq(cuentas.codigo, lineasCompra.cuenta))).where(inArray(lineasCompra.documentoId, ids)).orderBy(asc(lineasCompra.orden)), (x) => x.documentoId) : new Map<string, never[]>()
  const viajes = docs.filter((x) => x.clase === 'desplazamiento' && x.tipo === 'titular').map((x) => x.id), suyos = viajes.length ? Map.groupBy(await tx.select({ documentoId: tramos.documentoId, tipo: tramos.tipo, importe: tramos.importe }).from(tramos).where(inArray(tramos.documentoId, viajes)), (x) => x.documentoId) : null
  const facturas = docs.flatMap((x) => {
    const viaje = x.clase === 'desplazamiento', dietas = sumar((suyos?.get(x.id) ?? []).filter((y) => y.tipo === 'dieta').map((y) => y.importe))
    const partes = (lineas.get(x.id) ?? []).flatMap((l) => {
      const concepto: ConceptoLibro = l.nombre === t('libros.cuotaAutonomo') ? 'cuotaAutonomo' : viaje && l.cuenta.startsWith('629') ? (x.tipo === 'titular' ? 'otrosServicios' : 'dietas') : conceptoGasto(l.cuenta), gasto = l.base + l.cuota - deducibleDe(l)
      // Lo que come el dueño del negocio va aparte: tiene su propio límite
      if (viaje && x.tipo === 'titular' && dietas && l.cuenta.startsWith('629')) return [...(l.base > dietas ? [{ ...l, concepto, detalle: l.concepto, base: l.base - dietas, gasto: gasto - dietas }] : []), { ...l, concepto: 'manutencion' as const, detalle: l.concepto, base: dietas, gasto: dietas }]
      return [{ ...l, concepto, detalle: l.concepto, gasto }]
    })
    const grupos = [...Map.groupBy(partes, (l) => `${l.iva}|${l.ivaPct}|${l.concepto}`).values()], bases = grupos.map((g) => sumar(g.map((l) => l.base))), retenido = repartir(x.retencion, bases)
    return grupos.map((g, i): FilaLibro => ({
      id: `${x.id}-${i}`, href: `compras/gastos/${x.id}`, numero: x.codigo!, suyo: x.numero, fecha: x.fecha, fechaOperacion: null, nombre: x.proveedor?.razonSocial ?? (viaje ? x.empleado : null), nif: x.proveedor?.nif ?? null, concepto: g[0]!.concepto, detalle: [...new Set(g.map((l) => l.detalle).filter(Boolean))].join(', ') || g[0]!.nombre,
      base: bases[i]!, pct: g[0]!.iva.startsWith('iva') ? pct(g[0]!.ivaPct) : null, cuota: sumar(g.map((l) => l.cuota)), recargo: 0n, retencionPct: x.retencion ? pct(x.retencionPct) : null, retencion: retenido[i]!, importe: importeDe(g[0]!.concepto, sumar(g.map((l) => l.gasto))),
    }))
  })
  return 'id' in q ? facturas : [...facturas, ...await sueltos(tx, empresaId, q, '6')]
}

const ordenar = (f: FilaLibro[]) => f.sort((a, b) => a.fecha.localeCompare(b.fecha))
const delAnio = (anio: number) => ({ desde: `${anio}-01-01`, hasta: `${anio}-12-31` })
export const libroIngresos = (c: Contexto, anio: number) => conPermiso(c, 'contabilidad', 'ver', async (tx) => ordenar(await ingresos(tx, c.empresaId, delAnio(anio))))
export const libroGastos = (c: Contexto, anio: number) => conPermiso(c, 'contabilidad', 'ver', async (tx) => ordenar(await gastos(tx, c.empresaId, delAnio(anio))))
/** Cómo queda anotado un solo documento. */
export const anotacionDe = (c: Contexto, de: 'venta' | 'compra', id: string) => conPermiso(c, 'contabilidad', 'ver', (tx) => (de === 'venta' ? ingresos : gastos)(tx, c.empresaId, { id }))

export type FilaBien = { id: string; nombre: string; factura: string | null; proveedor: string | null; nif: string | null; fechaCompra: string; inicio: string; valor: bigint; amortizable: bigint; porcentaje: string; cuota: bigint; acumulada: bigint; bajaFecha: string | null; bajaMotivo: 'venta' | 'baja' | null; bajaFactura: string | null }
/** Los bienes que había en algún momento del año, con lo amortizado ese año y en total (artículo 4 de la orden). */
export const libroBienes = (c: Contexto, anio: number) => conPermiso(c, 'contabilidad', 'ver', async (tx): Promise<FilaBien[]> => {
  const { desde, hasta } = delAnio(anio), a = activos
  const filas = await tx.select({ a, factura: documentosCompra.numero, codigo: documentosCompra.codigo, proveedor: documentosCompra.proveedor, bajaFactura: documentosVenta.codigo }).from(a).leftJoin(documentosCompra, eq(documentosCompra.id, a.compraId)).leftJoin(documentosVenta, eq(documentosVenta.id, a.bajaFacturaId))
    .where(and(eq(a.empresaId, c.empresaId), isNull(a.eliminadoEn), sql`${a.fechaCompra} <= ${hasta} and (${a.bajaFecha} is null or ${a.bajaFecha} >= ${desde})`)).orderBy(asc(a.inicio), asc(a.nombre))
  const suyas = Map.groupBy(await tx.select({ activoId: amortizaciones.activoId, hasta: amortizaciones.hasta, importe: amortizaciones.importe }).from(amortizaciones).where(and(eq(amortizaciones.empresaId, c.empresaId), isNull(amortizaciones.anuladaEn))), (x) => x.activoId)
  return filas.map(({ a: x, ...r }) => {
    const todas = (suyas.get(x.id) ?? []).filter((y) => y.hasta <= hasta), despues = todas.filter((y) => !x.previoHasta || y.hasta > x.previoHasta)
    return { id: x.id, nombre: x.nombre, factura: r.factura ?? r.codigo, proveedor: r.proveedor?.razonSocial ?? null, nif: r.proveedor?.nif ?? null, fechaCompra: x.fechaCompra, inicio: x.inicio, valor: x.valor, amortizable: x.valor - x.residual, porcentaje: pct(x.porcentaje), cuota: sumar(todas.filter((y) => y.hasta >= desde).map((y) => y.importe)), acumulada: (x.previoHasta && x.previoHasta > hasta ? 0n : x.previo) + sumar(despues.map((y) => y.importe)), bajaFecha: x.bajaFecha && x.bajaFecha <= hasta ? x.bajaFecha : null, bajaMotivo: x.bajaFecha && x.bajaFecha <= hasta ? x.bajaMotivo : null, bajaFactura: r.bajaFactura }
  })
})

export type FilaProvision = { id: string; clase: 'provision' | 'suplido'; fecha: string; nombre: string | null; nif: string | null; concepto: string; importe: bigint; factura: string | null; href: string | null }
/** Lo que adelantan los clientes y lo que se paga en su nombre (artículo 6.3 de la orden). */
export const libroProvisiones = (c: Contexto, anio: number) => conPermiso(c, 'contabilidad', 'ver', async (tx): Promise<FilaProvision[]> => {
  const { desde, hasta } = delAnio(anio), p = provisiones, d = documentosVenta
  const suyas = await tx.select({ id: p.id, fecha: p.fecha, nombre: contactos.razonSocial, nif: contactos.nif, concepto: p.concepto, importe: p.importe, factura: p.factura }).from(p).innerJoin(contactos, eq(contactos.id, p.contactoId)).where(and(eq(p.empresaId, c.empresaId), isNull(p.eliminadoEn), between(p.fecha, desde, hasta)))
  const suplidos = await tx.select({ id: sql<string>`${lineasVenta.id}::text`, documentoId: d.id, fecha: d.fecha, factura: d.codigo, concepto: lineasVenta.concepto, importe: lineasVenta.importe }).from(lineasVenta).innerJoin(d, eq(d.id, lineasVenta.documentoId)).where(and(eq(d.empresaId, c.empresaId), eq(d.estado, 'emitida'), eq(lineasVenta.tipo, 'suplido'), between(d.fecha, desde, hasta)))
  return [...suyas.map((x): FilaProvision => ({ ...x, clase: 'provision', href: null })), ...suplidos.map(({ documentoId, ...x }): FilaProvision => ({ ...x, clase: 'suplido', nombre: null, nif: null, href: `ventas/facturas/${documentoId}` }))].sort((a, b) => a.fecha.localeCompare(b.fecha))
})

/** Años con algo anotado, del más reciente al más antiguo. */
export const aniosConLibros = (c: Contexto) => conPermiso(c, 'contabilidad', 'ver', async (tx) => (await tx.execute<{ anio: number }>(sql`select distinct ejercicio as anio from asientos where empresa_id = ${c.empresaId} union select distinct extract(year from fecha)::int from provisiones where empresa_id = ${c.empresaId} and eliminado_en is null order by 1 desc`)).rows.map((x) => x.anio))

// ─── Lo que se anota a mano ───

export const guardarProvision = (c: Contexto, id: string | null, d: DatosProvision) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const [k] = await tx.select({ id: contactos.id }).from(contactos).where(and(eq(contactos.empresaId, c.empresaId), eq(contactos.id, d.contactoId)))
  if (!k) throw new NoSePuede(t('libros.eligeCliente'), 'contactoId')
  await exigirMesAbierto(tx, c.empresaId, d.fecha)
  if (!id) return void await tx.insert(provisiones).values({ empresaId: c.empresaId, ...d })
  const r = await tx.update(provisiones).set({ ...d, actualizadoEn: new Date() }).where(and(eq(provisiones.empresaId, c.empresaId), eq(provisiones.id, id), isNull(provisiones.eliminadoEn))).returning({ id: provisiones.id })
  if (!r.length) throw new NoSePuede(t('libros.noExiste'))
})
export const quitarProvision = (c: Contexto, id: string) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const [p] = await tx.select({ fecha: provisiones.fecha }).from(provisiones).where(and(eq(provisiones.empresaId, c.empresaId), eq(provisiones.id, id), isNull(provisiones.eliminadoEn)))
  if (!p) throw new NoSePuede(t('libros.noExiste'))
  await exigirMesAbierto(tx, c.empresaId, p.fecha)
  await tx.update(provisiones).set({ eliminadoEn: new Date(), actualizadoEn: new Date() }).where(eq(provisiones.id, id))
})

/** Un ingreso sin factura, como una subvención. Entra en el banco: por dentro es un asiento a mano. */
export async function anotarIngreso(c: Contexto, d: DatosIngreso) {
  const longitud = await conPermiso(c, 'contabilidad', 'cambiar', async (tx) => (await tx.select({ n: empresas.longitudCuenta }).from(empresas).where(eq(empresas.id, c.empresaId)))[0]!.n), importe = paraEditar(aEuros(d.importe), 2)
  await guardarManual(c, null, esquemaAsiento.parse({ fecha: d.fecha, concepto: d.concepto, apuntes: [{ cuenta: subcuenta('572', longitud), debe: importe, haber: '' }, { cuenta: subcuenta(d.tipo === 'subvencion' ? '740' : '759', longitud), debe: '', haber: importe }] }))
}
export const quitarIngreso = (c: Contexto, id: string) => deshacerManual(c, id)
