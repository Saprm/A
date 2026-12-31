import { and, desc, eq, sql } from 'drizzle-orm'
import type { Contexto } from '@/db/conexion'
import { contactos, envios, personas, usuarios } from '@/db/esquema'
import { mandar } from '@/modulos/correo/servicio'
import { hoy } from '@/modulos/dinero/fechas'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conPermiso } from '@/modulos/permisos/servicio'
import { obtenerPrevio } from '@/modulos/previos/servicio'
import { dibujarPrevio, pdfFactura } from '@/modulos/ventas/pdf'
import { obtenerFactura } from '@/modulos/ventas/servicio'
import { t } from '@/textos'
import type { DatosEmail } from './esquema'
import type { Canal, ClaseEnvio } from './tipos'

export type Cual = { de: 'factura' | 'previo'; id: string }
const columna = (x: Cual) => (x.de === 'factura' ? { documentoId: x.id } : { previoId: x.id })

export const enviosDe = (c: Contexto, x: Cual) => conPermiso(c, 'ventas', 'ver', (tx) =>
  tx.select().from(envios).where(and(eq(envios.empresaId, c.empresaId), eq(x.de === 'factura' ? envios.documentoId : envios.previoId, x.id))).orderBy(desc(envios.creadoEn)))

/** A quién se puede enviar: las personas del contacto y los datos de su ficha. Marcadas, las que reciben los documentos. */
export const destinatarios = (c: Contexto, contactoId: string | null) => conPermiso(c, 'ventas', 'ver', async (tx) => {
  if (!contactoId) return { emails: [], telefonos: [] }
  const [k] = await tx.select({ nombre: contactos.razonSocial, email: contactos.email, telefono: contactos.telefono }).from(contactos).where(and(eq(contactos.empresaId, c.empresaId), eq(contactos.id, contactoId)))
  const suyas = await tx.select().from(personas).where(and(eq(personas.empresaId, c.empresaId), eq(personas.contactoId, contactoId))).orderBy(desc(personas.recibe), personas.nombre)
  const elegidas = suyas.some((p) => p.recibe && p.email)
  const todos = [...suyas.map((p) => ({ nombre: p.nombre, email: p.email, telefono: p.telefono, marcado: p.recibe })), ...(k ? [{ ...k, marcado: !elegidas }] : [])]
  return {
    emails: todos.flatMap((x) => (x.email ? [{ nombre: x.nombre, email: x.email, marcado: x.marcado }] : [])),
    telefonos: todos.flatMap((x) => (x.telefono ? [{ nombre: x.nombre, telefono: x.telefono }] : [])),
  }
})

/** El documento con su PDF. Un borrador no se envía. */
async function preparar(c: Contexto, x: Cual, clase: ClaseEnvio) {
  if (x.de === 'factura') {
    const f = await obtenerFactura(c, x.id)
    if (!f || f.eliminadoEn || f.estado !== 'emitida') throw new NoSePuede(t('envios.borrador'))
    if (clase === 'recordatorio' && !(f.pendiente > 0n && f.vence && f.vence < hoy())) throw new NoSePuede(t('envios.noVencida'))
    return { codigo: f.codigo!, pdf: () => pdfFactura(f) }
  }
  const d = await obtenerPrevio(c, x.id)
  if (!d || d.eliminadoEn || d.estado === 'borrador' || clase === 'recordatorio') throw new NoSePuede(t('envios.borrador'))
  return { codigo: d.codigo!, pdf: () => dibujarPrevio(d) }
}

const anotar = (c: Contexto, x: Cual, v: { clase: ClaseEnvio; canal: Canal; para: string; asunto?: string; texto: string }) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  const [u] = await tx.select({ nombre: usuarios.name }).from(usuarios).where(eq(usuarios.id, c.usuarioId))
  await tx.insert(envios).values({ empresaId: c.empresaId, ...columna(x), ...v, usuarioNombre: u?.nombre })
})

/** Solo se llama cuando la persona pulsa Enviar: ningún recordatorio sale solo. */
export async function enviarEmail(c: Contexto, x: Cual, d: DatosEmail) {
  await conPermiso(c, 'ventas', 'cambiar', async () => {})
  const { codigo, pdf } = await preparar(c, x, d.clase)
  await mandar(c, { para: d.para, copia: d.copia, asunto: d.asunto, texto: d.texto, adjuntos: [{ nombre: `${codigo}.pdf`, contenido: await pdf(), tipo: 'application/pdf' }] })
  await anotar(c, x, { clase: d.clase, canal: 'email', para: d.para.join(', '), asunto: d.asunto, texto: d.texto })
}

/** WhatsApp se abre en el aparato de la persona, que es quien lo envía. Aquí solo queda anotado que se abrió. */
export async function anotarWhatsapp(c: Contexto, x: Cual, d: { clase: ClaseEnvio; para: string; texto: string }) {
  await preparar(c, x, d.clase)
  await anotar(c, x, { ...d, canal: 'whatsapp', para: `+${d.para}` })
}

/** Facturas vencidas a las que no se les ha recordado el pago en las dos últimas semanas. Solo para avisar: no envía nada. */
export const porRecordar = (c: Contexto, dia = hoy()) => conPermiso(c, 'ventas', 'cambiar', async (tx) => (await tx.execute<{ id: string; codigo: string; cliente: string }>(sql`
  select v.id, v.codigo, v.cliente from ventas_resumen v where v.empresa_id = ${c.empresaId} and v.pendiente > 0 and v.vence < ${dia}
    and not exists (select 1 from envios e where e.empresa_id = ${c.empresaId} and e.documento_id = v.id and e.clase = 'recordatorio' and e.creado_en > ${dia}::date - 14) order by v.vence, v.codigo`)).rows)
