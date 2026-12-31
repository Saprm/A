import { and, asc, count, desc, eq, isNotNull, isNull, ne, sql } from 'drizzle-orm'
import type { Contexto } from '@/db/conexion'
import { contactos, direcciones, tarifas, tiposImpuesto } from '@/db/esquema'
import { conPermiso } from '@/modulos/permisos/servicio'
import type { DatosContacto } from './esquema'

export const POR_PAGINA = 25
const parecido = (q: string) => q.trim().replace(/[\\%_]/g, '\\$&')

/** Otro contacto con el mismo NIF, para avisar sin bloquear: una delegación puede repetirlo. */
export const contactoConNif = (c: Contexto, nif: string, salvo?: string) => conPermiso(c, 'ventas', 'ver', async (tx) => {
  const [r] = await tx.select({ id: contactos.id, razonSocial: contactos.razonSocial }).from(contactos)
    .where(and(eq(contactos.empresaId, c.empresaId), eq(contactos.nif, nif), isNull(contactos.eliminadoEn), salvo ? ne(contactos.id, salvo) : undefined)).limit(1)
  return r ?? null
})

export const crearContacto = (c: Contexto, d: DatosContacto & { campos?: Record<string, string> }) => conPermiso(c, 'ventas', 'cambiar', async (tx) =>
  (await tx.insert(contactos).values({ empresaId: c.empresaId, ...d }).returning({ id: contactos.id }))[0]!.id)

export const editarContacto = (c: Contexto, id: string, d: Partial<DatosContacto> & { campos?: Record<string, string>; eliminadoEn?: Date | null }) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  await tx.update(contactos).set({ ...d, actualizadoEn: new Date() }).where(and(eq(contactos.empresaId, c.empresaId), eq(contactos.id, id)))
})
export const papeleraContacto = (c: Contexto, id: string, dentro: boolean) => editarContacto(c, id, { eliminadoEn: dentro ? new Date() : null })

export const obtenerContacto = (c: Contexto, id: string) => conPermiso(c, 'ventas', 'ver', async (tx) => {
  const [r] = await tx.select().from(contactos).where(and(eq(contactos.empresaId, c.empresaId), eq(contactos.id, id)))
  if (!r) return null
  const [tarifa] = r.tarifaId ? await tx.select({ nombre: tarifas.nombre }).from(tarifas).where(eq(tarifas.id, r.tarifaId)) : []
  const { rows: [s] } = await tx.execute<{ pendiente: string; facturado: string; n: number }>(sql`
    select coalesce(sum(pendiente), 0) as pendiente, coalesce(sum(base) filter (where estado = 'emitida'), 0) as facturado, count(*)::int as n from ventas_resumen where contacto_id = ${id}`)
  const otras = await tx.select({ id: direcciones.id, nombre: direcciones.nombre }).from(direcciones).where(and(eq(direcciones.empresaId, c.empresaId), eq(direcciones.contactoId, id))).orderBy(asc(direcciones.nombre))
  return { ...r, direcciones: otras, tarifa: tarifa?.nombre ?? null, pendiente: BigInt(s!.pendiente), facturado: BigInt(s!.facturado), documentos: s!.n }
})

export type FiltroContactos = { q?: string; uso?: 'cliente' | 'proveedor'; orden?: 'nombre' | 'pendiente'; pagina?: number; papelera?: boolean }

export const listarContactos = (c: Contexto, f: FiltroContactos, porPagina = POR_PAGINA) => conPermiso(c, 'ventas', 'ver', async (tx) => {
  const q = f.q && parecido(f.q)
  const donde = and(
    eq(contactos.empresaId, c.empresaId), f.papelera ? isNotNull(contactos.eliminadoEn) : isNull(contactos.eliminadoEn),
    f.uso === 'cliente' ? contactos.esCliente : f.uso === 'proveedor' ? contactos.esProveedor : undefined,
    q ? sql`(sin_tildes(${contactos.razonSocial}) like '%' || sin_tildes(${q}) || '%' or sin_tildes(coalesce(${contactos.nombreComercial}, '')) like '%' || sin_tildes(${q}) || '%'
      or ${contactos.nif} like upper(${q}) || '%' or sin_tildes(array_to_string(${contactos.etiquetas}, ' ')) like '%' || sin_tildes(${q}) || '%')` : undefined)
  const pendiente = sql<string>`coalesce(p.pendiente, 0)`
  const filas = await tx.select({
    id: contactos.id, razonSocial: contactos.razonSocial, nombreComercial: contactos.nombreComercial, nif: contactos.nif, municipio: contactos.municipio, email: contactos.email, telefono: contactos.telefono,
    esCliente: contactos.esCliente, esProveedor: contactos.esProveedor, etiquetas: contactos.etiquetas, pendiente,
  }).from(contactos)
    .leftJoin(sql`(select contacto_id, sum(pendiente) as pendiente from ventas_resumen where estado = 'emitida' group by contacto_id) p`, sql`p.contacto_id = ${contactos.id}`)
    .where(donde).orderBy(...(f.orden === 'pendiente' ? [desc(pendiente)] : []), asc(sql`sin_tildes(${contactos.razonSocial})`), asc(contactos.id))
    .limit(porPagina).offset(((f.pagina ?? 1) - 1) * porPagina)
  const [n] = await tx.select({ n: count() }).from(contactos).where(donde)
  return { filas: filas.map((x) => ({ ...x, pendiente: BigInt(x.pendiente) })), cuantos: n!.n }
})

/** Tipos de IVA o de retención vigentes en una fecha. */
export const impuestosEn = (c: Contexto, fecha: string) => conPermiso(c, 'productos', 'ver', (tx) =>
  tx.select().from(tiposImpuesto).where(sql`${tiposImpuesto.desde} <= ${fecha} and (${tiposImpuesto.hasta} is null or ${tiposImpuesto.hasta} >= ${fecha})`).orderBy(asc(tiposImpuesto.orden)))

/** Todos los tipos, con sus fechas: en la factura cambian al cambiar la fecha. */
export const impuestosDesde = (c: Contexto) => conPermiso(c, 'productos', 'ver', (tx) => tx.select().from(tiposImpuesto).orderBy(asc(tiposImpuesto.orden)))
