import { randomUUID } from 'node:crypto'
import { and, asc, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm'
import { codigoError, type Contexto, type Tx } from '@/db/conexion'
import { adjuntos, camposPropios, contactos, direcciones, personas } from '@/db/esquema'
import { almacen, huellaDe } from '@/modulos/archivos/almacen'
import { leerNumero } from '@/modulos/dinero/calculo'
import { esFecha } from '@/modulos/dinero/fechas'
import { esUE, partirNifIva } from '@/modulos/paises'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conPermiso } from '@/modulos/permisos/servicio'
import { t } from '@/textos'
import type { DatosDireccion, DatosPersona } from './esquema'
import type { TipoCampo } from './tipos'
import { preguntarVies } from './vies'

// Lo que acompaña a un contacto: personas, direcciones, archivos, campos propios y su NIF en Europa

async function exigirContacto(tx: Tx, c: Contexto, id: string) {
  const [k] = await tx.select().from(contactos).where(and(eq(contactos.empresaId, c.empresaId), eq(contactos.id, id))).for('update')
  if (!k) throw new NoSePuede(t('ficha.noExiste'))
  return k
}
const suyo = (tabla: typeof personas | typeof direcciones | typeof adjuntos, c: Contexto, contactoId: string, id: string) => and(eq(tabla.empresaId, c.empresaId), eq(tabla.contactoId, contactoId), eq(tabla.id, id))

export const obtenerFicha = (c: Contexto, contactoId: string) => conPermiso(c, 'ventas', 'ver', async (tx) => ({
  personas: await tx.select().from(personas).where(and(eq(personas.empresaId, c.empresaId), eq(personas.contactoId, contactoId))).orderBy(asc(personas.nombre)),
  direcciones: await tx.select().from(direcciones).where(and(eq(direcciones.empresaId, c.empresaId), eq(direcciones.contactoId, contactoId))).orderBy(asc(direcciones.nombre)),
  adjuntos: await tx.select().from(adjuntos).where(and(eq(adjuntos.empresaId, c.empresaId), eq(adjuntos.contactoId, contactoId))).orderBy(desc(adjuntos.creadoEn)),
}))

export const guardarPersona = (c: Contexto, contactoId: string, id: string | null, d: DatosPersona) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  await exigirContacto(tx, c, contactoId)
  if (id) await tx.update(personas).set({ ...d, actualizadoEn: new Date() }).where(suyo(personas, c, contactoId, id))
  else await tx.insert(personas).values({ empresaId: c.empresaId, contactoId, ...d })
})
export const quitarPersona = (c: Contexto, contactoId: string, id: string) => conPermiso(c, 'ventas', 'cambiar', async (tx) => { await tx.delete(personas).where(suyo(personas, c, contactoId, id)) })

export const guardarDireccion = (c: Contexto, contactoId: string, id: string | null, d: DatosDireccion) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  await exigirContacto(tx, c, contactoId)
  if (id) await tx.update(direcciones).set({ ...d, actualizadoEn: new Date() }).where(suyo(direcciones, c, contactoId, id))
  else await tx.insert(direcciones).values({ empresaId: c.empresaId, contactoId, ...d })
})
/** Los documentos terminados llevan su copia: quitarla no los cambia. */
export const quitarDireccion = (c: Contexto, contactoId: string, id: string) => conPermiso(c, 'ventas', 'cambiar', async (tx) => { await tx.delete(direcciones).where(suyo(direcciones, c, contactoId, id)) })

// ─── Archivos ───

export const TOPE_ARCHIVO = 8 * 1024 * 1024
const claveArchivo = (c: Contexto, id: string) => `contactos/${c.empresaId}/${id}`

export async function adjuntar(c: Contexto, contactoId: string, nombre: string, contenido: Buffer) {
  if (!contenido.length) throw new NoSePuede(t('ficha.archivoVacio'), 'archivo')
  if (contenido.length > TOPE_ARCHIVO) throw new NoSePuede(t('ficha.archivoGrande'), 'archivo')
  const limpio = nombre.normalize('NFC').replace(/[\p{Cc}\p{Cf}/\\:*?"<>|]/gu, '_').trim().slice(-150) || t('ficha.archivo')
  const id = randomUUID()
  await conPermiso(c, 'ventas', 'cambiar', async (tx) => { await exigirContacto(tx, c, contactoId) })
  // Primero el archivo: si algo falla después, sobra un archivo, pero nunca falta uno que la ficha anuncia
  await almacen.guardar(claveArchivo(c, id), contenido)
  await conPermiso(c, 'ventas', 'cambiar', (tx) => tx.insert(adjuntos).values({ id, empresaId: c.empresaId, contactoId, nombre: limpio, bytes: contenido.length, huella: huellaDe(contenido) }))
  return id
}

export async function abrirAdjunto(c: Contexto, contactoId: string, id: string) {
  const [a] = await conPermiso(c, 'ventas', 'ver', (tx) => tx.select().from(adjuntos).where(suyo(adjuntos, c, contactoId, id)))
  const contenido = a && await almacen.leer(claveArchivo(c, a.id))
  if (!a || !contenido) return null
  if (huellaDe(contenido) !== a.huella) throw new Error(`El archivo ${a.id} no es el que se guardó`)
  return { nombre: a.nombre, contenido }
}

export const papeleraAdjunto = (c: Contexto, contactoId: string, id: string, dentro: boolean) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  await tx.update(adjuntos).set({ eliminadoEn: dentro ? new Date() : null }).where(and(suyo(adjuntos, c, contactoId, id), dentro ? isNull(adjuntos.eliminadoEn) : isNotNull(adjuntos.eliminadoEn)))
})

export const borrarArchivos = (empresaId: string) => almacen.vaciar(`contactos/${empresaId}`)

// ─── Campos propios ───

export const listarCampos = (c: Contexto) => conPermiso(c, 'ventas', 'ver', (tx) => tx.select({ id: camposPropios.id, nombre: camposPropios.nombre, tipo: camposPropios.tipo }).from(camposPropios).where(eq(camposPropios.empresaId, c.empresaId)).orderBy(asc(camposPropios.creadoEn)))

export async function crearCampo(c: Contexto, d: { nombre: string; tipo: TipoCampo }) {
  try {
    await conPermiso(c, 'ajustes', 'cambiar', async (tx) => {
      if ((await tx.select({ id: camposPropios.id }).from(camposPropios).where(eq(camposPropios.empresaId, c.empresaId))).length >= 20) throw new NoSePuede(t('camposPropios.muchos'))
      await tx.insert(camposPropios).values({ empresaId: c.empresaId, ...d })
    })
  } catch (e) {
    if (codigoError(e) === '23505') throw new NoSePuede(t('camposPropios.repetido'), 'nombre')
    throw e
  }
}
/** Lo que hubiera escrito en él se quita de las fichas. Queda en el historial. */
export const quitarCampo = (c: Contexto, id: string) => conPermiso(c, 'ajustes', 'cambiar', async (tx) => {
  await tx.update(contactos).set({ campos: sql`${contactos.campos} - ${id}::text`, actualizadoEn: new Date() }).where(and(eq(contactos.empresaId, c.empresaId), sql`${contactos.campos} ? ${id}::text`))
  await tx.delete(camposPropios).where(and(eq(camposPropios.empresaId, c.empresaId), eq(camposPropios.id, id)))
})

/** Revisa lo escrito en los campos propios. En el formulario se llaman campo_ y su id. */
export async function leerCampos(c: Contexto, datos: FormData) {
  const valores: Record<string, string> = {}, errores: Record<string, string> = {}
  for (const { id, tipo } of await listarCampos(c)) {
    const v = String(datos.get(`campo_${id}`) ?? '').trim()
    if (!v) continue
    const n = tipo === 'numero' ? leerNumero(v) : null
    if (tipo === 'numero' && !n) errores[`campo_${id}`] = t('errores.numero')
    else if (tipo === 'fecha' && !esFecha(v)) errores[`campo_${id}`] = t('errores.fecha')
    else if (v.length > 300) errores[`campo_${id}`] = t('errores.largo', { max: 300 })
    valores[id] = n ? n.toString() : v
  }
  return { valores, errores }
}

// ─── NIF europeo ───

/** Pregunta al registro europeo y guarda la respuesta con su fecha. Si no contesta, no se guarda nada. */
export async function comprobarVies(c: Contexto, contactoId: string) {
  const k = await conPermiso(c, 'ventas', 'cambiar', (tx) => exigirContacto(tx, c, contactoId))
  const partes = k.nif && k.pais !== 'ES' && esUE(k.pais) ? partirNifIva(k.nif, k.pais) : null
  if (!partes) throw new NoSePuede(t('vies.soloUe'))
  const r = await preguntarVies(partes.pais, partes.numero)
  if (!r) throw new NoSePuede(t('vies.sinRespuesta'))
  await conPermiso(c, 'ventas', 'cambiar', (tx) => tx.update(contactos).set({ viesNif: k.nif, viesValido: r.valido, viesNombre: r.nombre, viesEn: new Date(), actualizadoEn: new Date() }).where(and(eq(contactos.empresaId, c.empresaId), eq(contactos.id, contactoId))))
  return r
}
