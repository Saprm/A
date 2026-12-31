import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import type { Contexto, Tx } from '@/db/conexion'
import { apuntes, asientos, contactos, contadores, cuentas, empresas, lineasVenta, planCuentas, type TipoAsiento } from '@/db/esquema'
import { sumar } from '@/modulos/dinero/calculo'
import { conPermiso } from '@/modulos/permisos/servicio'
import { NoSePuede } from '@/modulos/permisos/calculo'
import type { Motivo } from '@/modulos/ventas/tipos'
import { importeLinea } from '@/modulos/ventas/calculo'
import { t } from '@/textos'
import type { DocumentoPorque } from './porque'
import { NUMERO_RECARGO, RAIZ, subcuenta, type ApunteNuevo } from './calculo'

export const POR_PAGINA = 25

/** Siguiente número de una cuenta. Quien llega a la vez espera, así que no hay huecos ni repetidos. */
export async function siguiente(tx: Tx, empresaId: string, clave: string, anio = 0) {
  const [f] = await tx.insert(contadores).values({ empresaId, clave, anio, ultimo: 1 })
    .onConflictDoUpdate({ target: [contadores.empresaId, contadores.clave, contadores.anio], set: { ultimo: sql`${contadores.ultimo} + 1` } })
    .returning({ ultimo: contadores.ultimo })
  return f!.ultimo
}

type EmpresaPlan = Pick<typeof empresas.$inferSelect, 'id' | 'plan' | 'longitudCuenta'>

async function crearCuenta(tx: Tx, empresaId: string, codigo: string, nombre: string) {
  await tx.insert(cuentas).values({ empresaId, codigo, nombre }).onConflictDoNothing()
  return codigo
}

/** Subcuenta general, como 47700000. La primera vez toma el nombre del cuadro oficial. */
export async function cuentaGeneral(tx: Tx, e: EmpresaPlan, raiz: string) {
  const codigo = subcuenta(raiz, e.longitudCuenta)
  const [oficial] = await tx.select({ nombre: planCuentas.nombre }).from(planCuentas).where(and(eq(planCuentas.plan, e.plan), eq(planCuentas.codigo, raiz)))
  if (!oficial) throw new Error(`Falta la cuenta ${raiz} en el cuadro oficial`)
  return crearCuenta(tx, e.id, codigo, oficial.nombre)
}

export const cuentaRecargo = (tx: Tx, e: EmpresaPlan) => crearCuenta(tx, e.id, subcuenta(RAIZ.iva, e.longitudCuenta, NUMERO_RECARGO), t('asientos.cuentaRecargo'))

/** La subcuenta del cliente, 43000001. Se crea con su primera factura. */
export async function cuentaDeCliente(tx: Tx, e: EmpresaPlan, contacto: { id: string; razonSocial: string; cuentaCliente: string | null }) {
  if (contacto.cuentaCliente) return contacto.cuentaCliente
  const codigo = subcuenta(RAIZ.clientes, e.longitudCuenta, await siguiente(tx, e.id, `cuenta:${RAIZ.clientes}`))
  await crearCuenta(tx, e.id, codigo, contacto.razonSocial)
  await tx.update(contactos).set({ cuentaCliente: codigo }).where(eq(contactos.id, contacto.id))
  return codigo
}

/** Guarda un asiento. La base de datos comprueba además que cuadra. */
export async function crearAsiento(tx: Tx, empresaId: string, a: { fecha: string; tipo: TipoAsiento; concepto: string; documentoId: string; apuntes: ApunteNuevo[] }) {
  const ejercicio = Number(a.fecha.slice(0, 4))
  const numero = await siguiente(tx, empresaId, 'asiento', ejercicio)
  const [f] = await tx.insert(asientos).values({ empresaId, ejercicio, numero, fecha: a.fecha, tipo: a.tipo, concepto: a.concepto, documentoId: a.documentoId }).returning({ id: asientos.id })
  await tx.insert(apuntes).values(a.apuntes.map((x, orden) => ({ ...x, empresaId, asientoId: f!.id, orden })))
  return f!.id
}

type Fechas = { desde?: string; hasta?: string }
const entre = (f: Fechas) => sql`${f.desde ? sql`and s.fecha >= ${f.desde}` : sql``} ${f.hasta ? sql`and s.fecha <= ${f.hasta}` : sql``}`

export type ApunteLista = { cuenta: string; nombre: string; debe: bigint; haber: bigint }
export type AsientoLista = { id: string; ejercicio: number; numero: number; fecha: string; tipo: TipoAsiento; concepto: string; documentoId: string; codigo: string; apuntes: ApunteLista[]; total: bigint }

async function conApuntes(tx: Tx, filas: Omit<AsientoLista, 'apuntes' | 'total'>[]): Promise<AsientoLista[]> {
  if (!filas.length) return []
  const { rows } = await tx.execute<{ asiento: string; cuenta: string; nombre: string; debe: string; haber: string }>(sql`
    select a.asiento_id as asiento, a.cuenta, c.nombre, a.debe, a.haber from apuntes a
    join cuentas c on c.empresa_id = a.empresa_id and c.codigo = a.cuenta
    where a.asiento_id = any(${`{${filas.map((f) => f.id).join(',')}}`}::uuid[]) order by a.asiento_id, a.orden`)
  const por = Map.groupBy(rows, (r) => r.asiento)
  return filas.map((f) => {
    const suyos = (por.get(f.id) ?? []).map((r) => ({ cuenta: r.cuenta, nombre: r.nombre, debe: BigInt(r.debe), haber: BigInt(r.haber) }))
    return { ...f, apuntes: suyos, total: sumar(suyos.map((a) => a.debe)) }
  })
}

const COLUMNAS = sql`s.id, s.ejercicio, s.numero, s.fecha, s.tipo, s.concepto, s.documento_id as "documentoId", d.codigo`

/** Diario, del más reciente al más antiguo. */
export const listarAsientos = (c: Contexto, f: Fechas & { q?: string; pagina?: number }, porPagina = POR_PAGINA) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const q = f.q?.trim()
  const donde = sql`s.empresa_id = ${c.empresaId} ${entre(f)} ${q ? sql`and (sin_tildes(s.concepto) like '%' || sin_tildes(${q.replace(/[\\%_]/g, '\\$&')}) || '%' or s.numero::text = ${q})` : sql``}`
  const pagina = f.pagina ?? 1
  const [{ rows }, { rows: [n] }] = [
    await tx.execute<Omit<AsientoLista, 'apuntes' | 'total'>>(sql`select ${COLUMNAS} from asientos s join documentos_venta d on d.id = s.documento_id where ${donde}
      order by s.fecha desc, s.ejercicio desc, s.numero desc limit ${porPagina} offset ${(pagina - 1) * porPagina}`),
    await tx.execute<{ n: number }>(sql`select count(*)::int as n from asientos s where ${donde}`),
  ]
  return { filas: await conApuntes(tx, rows), cuantos: n!.n }
})

export const obtenerAsiento = (c: Contexto, id: string) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const { rows } = await tx.execute<Omit<AsientoLista, 'apuntes' | 'total'>>(sql`select ${COLUMNAS} from asientos s join documentos_venta d on d.id = s.documento_id where s.id = ${id}`)
  return (await conApuntes(tx, rows))[0] ?? null
})

/** Los asientos de una factura y de sus cobros. */
export const asientosDeDocumento = (c: Contexto, documentoId: string) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const { rows } = await tx.execute<Omit<AsientoLista, 'apuntes' | 'total'>>(sql`select ${COLUMNAS} from asientos s join documentos_venta d on d.id = s.documento_id
    where s.documento_id = ${documentoId} order by s.creado_en, s.ejercicio, s.numero`)
  return conApuntes(tx, rows)
})

export type CuentaLista = { codigo: string; nombre: string; debe: bigint; haber: bigint; activa: boolean }

/** Subcuentas de la empresa con sus sumas. */
export const listarCuentas = (c: Contexto, f: Fechas & { q?: string; soloConMovimientos?: boolean }) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const q = f.q?.trim().replace(/[\\%_]/g, '\\$&')
  const { rows } = await tx.execute<{ codigo: string; nombre: string; debe: string; haber: string; activa: boolean }>(sql`
    select c.codigo, c.nombre, c.activa, coalesce(m.debe, 0) as debe, coalesce(m.haber, 0) as haber from cuentas c
    left join (select a.cuenta, sum(a.debe) as debe, sum(a.haber) as haber from apuntes a join asientos s on s.id = a.asiento_id
      where a.empresa_id = ${c.empresaId} ${entre(f)} group by a.cuenta) m on m.cuenta = c.codigo
    where c.empresa_id = ${c.empresaId} ${f.soloConMovimientos ? sql`and m.cuenta is not null` : sql``}
      ${q ? sql`and (c.codigo like ${`${q}%`} or sin_tildes(c.nombre) like '%' || sin_tildes(${q}) || '%')` : sql``}
    order by c.codigo limit 1000`)
  return rows.map((r) => ({ ...r, debe: BigInt(r.debe), haber: BigInt(r.haber) }))
})

export type LineaMayor = { asientoId: string; ejercicio: number; numero: number; fecha: string; concepto: string; debe: bigint; haber: bigint; saldo: bigint }

/** Movimientos de una cuenta con su saldo acumulado, en orden de fecha. */
export const mayor = (c: Contexto, codigo: string, f: Fechas & { pagina?: number }) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const [cuenta] = await tx.select().from(cuentas).where(and(eq(cuentas.empresaId, c.empresaId), eq(cuentas.codigo, codigo)))
  if (!cuenta) return null
  const pagina = f.pagina ?? 1
  // El saldo se acumula desde el primer movimiento y las fechas se filtran después
  const { rows } = await tx.execute<Record<'debe' | 'haber' | 'saldo', string> & Pick<LineaMayor, 'asientoId' | 'ejercicio' | 'numero' | 'fecha' | 'concepto'>>(sql`
    select * from (select s.id as "asientoId", s.ejercicio, s.numero, s.fecha, s.concepto, a.debe, a.haber,
      sum(a.debe - a.haber) over (order by s.fecha, s.ejercicio, s.numero, a.orden) as saldo, a.orden
      from apuntes a join asientos s on s.id = a.asiento_id where a.empresa_id = ${c.empresaId} and a.cuenta = ${codigo}) s
    where true ${entre(f)} order by s.fecha, s.ejercicio, s.numero, s.orden limit ${POR_PAGINA} offset ${(pagina - 1) * POR_PAGINA}`)
  const { rows: [t_] } = await tx.execute<{ n: number; debe: string; haber: string; anterior: string }>(sql`
    select (count(*) filter (where true ${entre(f)}))::int as n, coalesce(sum(a.debe) filter (where true ${entre(f)}), 0) as debe, coalesce(sum(a.haber) filter (where true ${entre(f)}), 0) as haber,
      coalesce(sum(a.debe - a.haber) filter (where ${f.desde ? sql`s.fecha < ${f.desde}` : sql`false`}), 0) as anterior
    from apuntes a join asientos s on s.id = a.asiento_id where a.empresa_id = ${c.empresaId} and a.cuenta = ${codigo}`)
  const debe = BigInt(t_!.debe), haber = BigInt(t_!.haber), anterior = BigInt(t_!.anterior)
  return {
    cuenta, cuantos: t_!.n, debe, haber, anterior, saldo: anterior + debe - haber,
    filas: rows.map((r) => ({ ...r, debe: BigInt(r.debe), haber: BigInt(r.haber), saldo: BigInt(r.saldo) })) as LineaMayor[],
  }
})

/** Cuadro oficial del plan elegido por la empresa. */
export const cuadroOficial = (c: Contexto, q?: string) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const busca = q?.trim().replace(/[\\%_]/g, '\\$&')
  const [e] = await tx.select({ plan: empresas.plan }).from(empresas).where(eq(empresas.id, c.empresaId))
  return tx.select({ codigo: planCuentas.codigo, nombre: planCuentas.nombre }).from(planCuentas)
    .where(and(eq(planCuentas.plan, e!.plan), busca ? sql`(${planCuentas.codigo} like ${`${busca}%`} or sin_tildes(${planCuentas.nombre}) like '%' || sin_tildes(${busca}) || '%')` : undefined))
    .orderBy(asc(planCuentas.codigo))
})

/** Subcuenta propia, colgada de una cuenta del cuadro oficial. */
export const anadirCuenta = (c: Contexto, d: { codigo: string; nombre: string }) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const [e] = await tx.select().from(empresas).where(eq(empresas.id, c.empresaId))
  if (d.codigo.length !== e!.longitudCuenta) throw new NoSePuede(t('cuentas.longitud', { n: e!.longitudCuenta }), 'codigo')
  const oficiales = await tx.select({ codigo: planCuentas.codigo }).from(planCuentas).where(eq(planCuentas.plan, e!.plan))
  if (!oficiales.some((o) => o.codigo.length >= 3 && d.codigo.startsWith(o.codigo))) throw new NoSePuede(t('cuentas.sinRaiz'), 'codigo')
  if (d.codigo.startsWith(RAIZ.clientes)) throw new NoSePuede(t('cuentas.deCliente'), 'codigo')
  const r = await tx.insert(cuentas).values({ empresaId: c.empresaId, ...d }).onConflictDoNothing().returning({ codigo: cuentas.codigo })
  if (!r.length) throw new NoSePuede(t('cuentas.repetida'), 'codigo')
})

/** Datos de las facturas que hacen falta para explicar sus asientos. */
export const datosPorque = (c: Contexto, documentos: string[]) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  if (!documentos.length) return new Map<string, DocumentoPorque>()
  const { rows } = await tx.execute<{ id: string; codigo: string; cliente: string; base: string; iva: string; retencion: string; pct: string; pendiente: string; conIva: boolean; recargo: string; suplidos: string; motivo: Motivo | null; original: string | null; conCliente: boolean; desglose: DocumentoPorque['desglose'] }>(sql`
    select d.id, d.codigo, v.cliente, d.base, d.cuota_iva as iva, d.cuota_retencion as retencion, d.retencion_pct as pct, v.pendiente, d.precios_con_iva as "conIva", d.cuota_recargo as recargo, d.suplidos, d.motivo, o.codigo as original, d.cliente is not null as "conCliente", d.desglose
    from documentos_venta d left join documentos_venta o on o.id = d.rectifica_id join ventas_resumen v on v.id = d.id where d.id = any(${`{${[...new Set(documentos)].join(',')}}`}::uuid[])`)
  const lineas = Map.groupBy(await tx.select().from(lineasVenta).where(inArray(lineasVenta.documentoId, rows.map((r) => r.id))), (l) => l.documentoId)
  // Todo lo descontado: lo que valdrían las líneas enteras, menos lo que se ha facturado
  const descuento = (r: (typeof rows)[number]) => (lineas.get(r.id) ?? []).filter((l) => l.tipo !== 'suplido').reduce((s, l) => s + importeLinea({ cantidad: l.cantidad, precio: l.precio }), 0n) - BigInt(r.base) - (r.conIva ? BigInt(r.iva) : 0n)
  return new Map(rows.map((r): [string, DocumentoPorque] => [r.id, { descuento: descuento(r), codigo: r.codigo, motivo: r.motivo, original: r.original, cuotaRecargo: BigInt(r.recargo), suplidos: BigInt(r.suplidos), cliente: r.conCliente ? r.cliente : t('ventas.sinIdentificar'), base: BigInt(r.base), cuotaIva: BigInt(r.iva), cuotaRetencion: BigInt(r.retencion), retencionPct: r.pct, pendiente: BigInt(r.pendiente), desglose: r.desglose }]))
})
