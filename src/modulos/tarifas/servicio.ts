import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm'
import type { z } from 'zod'
import type { Contexto } from '@/db/conexion'
import { contactos, preciosTarifa, productos, tarifas } from '@/db/esquema'
import { D } from '@/modulos/dinero/calculo'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conPermiso } from '@/modulos/permisos/servicio'
import { t } from '@/textos'
import type { esquemaPrecio, esquemaTarifa } from './esquema'

/** Precio con el descuento de la tarifa, con céntimos o con los decimales que ya tuviera. */
export const rebajar = (precio: string, descuento: string) => { const p = new D(precio); return p.times(new D(100).minus(descuento)).div(100).toDecimalPlaces(Math.max(2, p.decimalPlaces())).toString() }

export const listarTarifas = (c: Contexto) => conPermiso(c, 'productos', 'ver', (tx) => tx.select({
  id: tarifas.id, nombre: tarifas.nombre, descuento: tarifas.descuento,
  // Con el nombre de la tabla escrito: dentro de una subconsulta hay dos «id»
  precios: sql<number>`(select count(*)::int from precios_tarifa p where p.tarifa_id = tarifas.id)`, clientes: sql<number>`(select count(*)::int from contactos k where k.tarifa_id = tarifas.id and k.eliminado_en is null)`,
}).from(tarifas).where(and(eq(tarifas.empresaId, c.empresaId), isNull(tarifas.eliminadoEn))).orderBy(asc(tarifas.nombre)))

export const obtenerTarifa = (c: Contexto, id: string) => conPermiso(c, 'productos', 'ver', async (tx) => {
  const [r] = await tx.select().from(tarifas).where(and(eq(tarifas.empresaId, c.empresaId), eq(tarifas.id, id), isNull(tarifas.eliminadoEn)))
  if (!r) return null
  const precios = await tx.select({ id: preciosTarifa.id, precio: preciosTarifa.precio, productoId: productos.id, nombre: productos.nombre, catalogo: productos.precio }).from(preciosTarifa)
    .innerJoin(productos, eq(productos.id, preciosTarifa.productoId)).where(eq(preciosTarifa.tarifaId, id)).orderBy(asc(sql`sin_tildes(${productos.nombre})`))
  return { ...r, precios }
})

export const guardarTarifa = (c: Contexto, id: string | null, d: z.output<typeof esquemaTarifa>) => conPermiso(c, 'productos', 'cambiar', async (tx) => {
  if (!id) return (await tx.insert(tarifas).values({ empresaId: c.empresaId, ...d }).returning({ id: tarifas.id }))[0]!.id
  await tx.update(tarifas).set({ ...d, actualizadoEn: new Date() }).where(and(eq(tarifas.empresaId, c.empresaId), eq(tarifas.id, id)))
  return id
})

/** Al quitar una tarifa, sus clientes vuelven a los precios del catálogo. Lo ya facturado no cambia. */
export const quitarTarifa = (c: Contexto, id: string) => conPermiso(c, 'productos', 'cambiar', async (tx) => {
  await tx.update(contactos).set({ tarifaId: null }).where(and(eq(contactos.empresaId, c.empresaId), eq(contactos.tarifaId, id)))
  await tx.update(tarifas).set({ eliminadoEn: new Date() }).where(and(eq(tarifas.empresaId, c.empresaId), eq(tarifas.id, id)))
})

export const ponerPrecio = (c: Contexto, tarifaId: string, d: z.output<typeof esquemaPrecio>) => conPermiso(c, 'productos', 'cambiar', async (tx) => {
  const [p] = await tx.select({ id: productos.id }).from(productos).where(and(eq(productos.empresaId, c.empresaId), eq(productos.id, d.productoId)))
  if (!p) throw new NoSePuede(t('tarifas.eligeProducto'), 'productoId')
  await tx.insert(preciosTarifa).values({ empresaId: c.empresaId, tarifaId, ...d }).onConflictDoUpdate({ target: [preciosTarifa.empresaId, preciosTarifa.tarifaId, preciosTarifa.productoId], set: { precio: d.precio } })
})
export const quitarPrecio = (c: Contexto, id: string) => conPermiso(c, 'productos', 'cambiar', async (tx) => {
  await tx.delete(preciosTarifa).where(and(eq(preciosTarifa.empresaId, c.empresaId), eq(preciosTarifa.id, id)))
})

/** Pone a unos productos el precio que tienen para un cliente. */
export const conTarifa = <P extends { id: string; precio: string }>(c: Contexto, contactoId: string, lista: P[]) => conPermiso(c, 'productos', 'ver', async (tx) => {
  const [x] = await tx.select({ id: tarifas.id, descuento: tarifas.descuento }).from(contactos).innerJoin(tarifas, eq(tarifas.id, contactos.tarifaId)).where(and(eq(contactos.empresaId, c.empresaId), eq(contactos.id, contactoId), isNull(tarifas.eliminadoEn)))
  if (!x || !lista.length) return lista
  const propios = new Map((await tx.select().from(preciosTarifa).where(and(eq(preciosTarifa.tarifaId, x.id), inArray(preciosTarifa.productoId, lista.map((p) => p.id))))).map((p) => [p.productoId, p.precio]))
  return lista.map((p) => ({ ...p, precio: propios.get(p.id) ?? rebajar(p.precio, x.descuento) }))
})
