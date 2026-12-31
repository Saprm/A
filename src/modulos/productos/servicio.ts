import { and, asc, count, eq, isNotNull, isNull, sql } from 'drizzle-orm'
import type { Contexto } from '@/db/conexion'
import { productos } from '@/db/esquema'
import { conPermiso } from '@/modulos/permisos/servicio'
import type { DatosProducto } from './esquema'

export const POR_PAGINA = 25

export const crearProducto = (c: Contexto, d: DatosProducto) => conPermiso(c, 'productos', 'cambiar', async (tx) =>
  (await tx.insert(productos).values({ empresaId: c.empresaId, ...d }).returning({ id: productos.id }))[0]!.id)

export const editarProducto = (c: Contexto, id: string, d: Partial<DatosProducto> & { eliminadoEn?: Date | null }) => conPermiso(c, 'productos', 'cambiar', async (tx) => {
  await tx.update(productos).set({ ...d, actualizadoEn: new Date() }).where(and(eq(productos.empresaId, c.empresaId), eq(productos.id, id)))
})
export const papeleraProducto = (c: Contexto, id: string, dentro: boolean) => editarProducto(c, id, { eliminadoEn: dentro ? new Date() : null })

export const obtenerProducto = (c: Contexto, id: string) => conPermiso(c, 'productos', 'ver', async (tx) =>
  (await tx.select().from(productos).where(and(eq(productos.empresaId, c.empresaId), eq(productos.id, id))))[0] ?? null)

export type FiltroProductos = { q?: string; tipo?: 'producto' | 'servicio'; pagina?: number; papelera?: boolean }

export const listarProductos = (c: Contexto, f: FiltroProductos, porPagina = POR_PAGINA) => conPermiso(c, 'productos', 'ver', async (tx) => {
  const q = f.q?.trim().replace(/[\\%_]/g, '\\$&')
  const donde = and(eq(productos.empresaId, c.empresaId), f.papelera ? isNotNull(productos.eliminadoEn) : isNull(productos.eliminadoEn), f.tipo ? eq(productos.tipo, f.tipo) : undefined,
    q ? sql`(sin_tildes(${productos.nombre}) like '%' || sin_tildes(${q}) || '%' or sin_tildes(coalesce(${productos.referencia}, '')) like sin_tildes(${q}) || '%')` : undefined)
  const filas = await tx.select().from(productos).where(donde).orderBy(asc(sql`sin_tildes(${productos.nombre})`), asc(productos.id)).limit(porPagina).offset(((f.pagina ?? 1) - 1) * porPagina)
  return { filas, cuantos: (await tx.select({ n: count() }).from(productos).where(donde))[0]!.n }
})
