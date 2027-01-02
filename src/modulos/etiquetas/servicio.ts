import { and, asc, eq, sql } from 'drizzle-orm'
import { conEmpresa, codigoError, type Contexto, type Tx } from '@/db/conexion'
import { apuntes, etiquetas, gruposEtiquetas } from '@/db/esquema'
import { SIN_REGULARIZAR } from '@/modulos/contabilidad/servicio'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conPermiso } from '@/modulos/permisos/servicio'
import { t } from '@/textos'
import { gruposQueNoSuman } from './calculo'
import type { DatosGrupo } from './esquema'
import type { GrupoEtiquetas, Reparto } from './tipos'

async function grupos(tx: Tx, empresaId: string): Promise<GrupoEtiquetas[]> {
  const suyas = await tx.select({ id: etiquetas.id, nombre: etiquetas.nombre, activa: etiquetas.activa, grupoId: etiquetas.grupoId }).from(etiquetas).where(eq(etiquetas.empresaId, empresaId)).orderBy(asc(sql`sin_tildes(${etiquetas.nombre})`))
  return (await tx.select({ id: gruposEtiquetas.id, nombre: gruposEtiquetas.nombre }).from(gruposEtiquetas).where(eq(gruposEtiquetas.empresaId, empresaId)).orderBy(asc(gruposEtiquetas.creadoEn)))
    .map((g) => ({ ...g, etiquetas: suyas.filter((x) => x.grupoId === g.id).map(({ id, nombre, activa }) => ({ id, nombre, activa })) }))
}

/** Para elegirlas en cualquier pantalla. Son solo nombres: las ve todo el que trabaja en la empresa. */
export const listarGrupos = (c: Contexto) => conEmpresa(c, (tx) => grupos(tx, c.empresaId))

/** Cada etiqueta tiene que existir, y dentro de cada grupo los porcentajes suman 100. La base de datos lo vuelve a comprobar. */
export async function exigirRepartos(tx: Tx, empresaId: string, repartos: (Reparto | undefined)[]) {
  const usados = repartos.filter((r) => r?.length) as Reparto[]
  if (!usados.length) return
  const todos = await grupos(tx, empresaId), existe = new Set(todos.flatMap((g) => g.etiquetas.map((e) => e.id)))
  for (const r of usados) {
    if (r.some((x) => !existe.has(x.etiqueta)) || new Set(r.map((x) => x.etiqueta)).size !== r.length) throw new NoSePuede(t('etiquetas.noExiste'))
    const [malo] = gruposQueNoSuman(r, todos)
    if (malo) throw new NoSePuede(t('etiquetas.noSuma', { grupo: malo.nombre }))
  }
}

const repetido = (e: unknown, clave: 'etiquetas.grupoRepetido' | 'etiquetas.repetida'): never => { if (codigoError(e) === '23505') throw new NoSePuede(t(clave), 'nombre'); throw e }

export const crearGrupo = (c: Contexto, d: DatosGrupo) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const [g] = await tx.insert(gruposEtiquetas).values({ empresaId: c.empresaId, nombre: d.nombre }).returning({ id: gruposEtiquetas.id })
  if (d.etiquetas.length) await tx.insert(etiquetas).values(d.etiquetas.map((nombre) => ({ empresaId: c.empresaId, grupoId: g!.id, nombre })))
  return g!.id
}).catch((e) => repetido(e, 'etiquetas.grupoRepetido'))

export const cambiarGrupo = (c: Contexto, id: string, nombre: string) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  await tx.update(gruposEtiquetas).set({ nombre, actualizadoEn: new Date() }).where(and(eq(gruposEtiquetas.empresaId, c.empresaId), eq(gruposEtiquetas.id, id)))
}).catch((e) => repetido(e, 'etiquetas.grupoRepetido'))

export const guardarEtiqueta = (c: Contexto, grupoId: string, id: string | null, d: { nombre?: string; activa?: boolean }) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  if (id) await tx.update(etiquetas).set({ ...d, actualizadoEn: new Date() }).where(and(eq(etiquetas.empresaId, c.empresaId), eq(etiquetas.id, id)))
  else await tx.insert(etiquetas).values({ empresaId: c.empresaId, grupoId, nombre: d.nombre! })
}).catch((e) => repetido(e, 'etiquetas.repetida'))

/** Solo lo que no se ha usado nunca. Lo demás se desactiva. */
export const borrarGrupo = (c: Contexto, id: string) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  await tx.delete(etiquetas).where(and(eq(etiquetas.empresaId, c.empresaId), eq(etiquetas.grupoId, id)))
  await tx.delete(gruposEtiquetas).where(and(eq(gruposEtiquetas.empresaId, c.empresaId), eq(gruposEtiquetas.id, id)))
}).catch((e) => { if (codigoError(e) === 'CU003') throw new NoSePuede(t('etiquetas.grupoUsado')); throw e })

export const borrarEtiqueta = (c: Contexto, id: string) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  await tx.delete(etiquetas).where(and(eq(etiquetas.empresaId, c.empresaId), eq(etiquetas.id, id)))
}).catch((e) => { if (codigoError(e) === 'CU003') throw new NoSePuede(t('etiquetas.usada')); throw e })

/** Etiquetas de un apunte ya hecho, también en el asiento de una factura emitida: no cambian ninguna cifra. */
export const cambiarReparto = (c: Contexto, apunteId: number, reparto: Reparto) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  await exigirRepartos(tx, c.empresaId, [reparto])
  const r = await tx.update(apuntes).set({ reparto }).where(and(eq(apuntes.empresaId, c.empresaId), eq(apuntes.id, apunteId))).returning({ id: apuntes.id })
  if (!r.length) throw new NoSePuede(t('etiquetas.sinApunte'))
})

export type FilaEtiqueta = { id: string; nombre: string; activa: boolean; ingresos: bigint; gastos: bigint }
/** Lo que gana y gasta cada etiqueta entre dos días, y lo que no lleva ninguna de ese grupo. */
export const resultadoPorEtiquetas = (c: Contexto, desde: string, hasta: string) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const lista = await grupos(tx, c.empresaId), dentro = sql`a.empresa_id = ${c.empresaId} and left(a.cuenta, 1) in ('6', '7') and ${SIN_REGULARIZAR} and s.fecha between ${desde} and ${hasta}`
  const { rows } = await tx.execute<{ etiqueta: string; ingresos: string; gastos: string }>(sql`select r.etiqueta, round(coalesce(sum((a.haber - a.debe) * r.pct / 100) filter (where a.cuenta like '7%'), 0)) as ingresos, round(coalesce(sum((a.debe - a.haber) * r.pct / 100) filter (where a.cuenta like '6%'), 0)) as gastos
    from apuntes a join asientos s on s.id = a.asiento_id cross join lateral jsonb_to_recordset(a.reparto) as r(etiqueta uuid, pct numeric) where ${dentro} group by r.etiqueta`)
  const { rows: [todo] } = await tx.execute<{ ingresos: string; gastos: string }>(sql`select coalesce(sum(a.haber - a.debe) filter (where a.cuenta like '7%'), 0) as ingresos, coalesce(sum(a.debe - a.haber) filter (where a.cuenta like '6%'), 0) as gastos from apuntes a join asientos s on s.id = a.asiento_id where ${dentro}`)
  const de = new Map(rows.map((r) => [r.etiqueta, { ingresos: BigInt(r.ingresos), gastos: BigInt(r.gastos) }])), nada = { ingresos: 0n, gastos: 0n }
  return lista.map((g) => {
    const filas: FilaEtiqueta[] = g.etiquetas.map((e) => ({ ...e, ...(de.get(e.id) ?? nada) }))
    return { id: g.id, nombre: g.nombre, filas, sinEtiqueta: { ingresos: BigInt(todo!.ingresos) - filas.reduce((s, x) => s + x.ingresos, 0n), gastos: BigInt(todo!.gastos) - filas.reduce((s, x) => s + x.gastos, 0n) } }
  })
})
