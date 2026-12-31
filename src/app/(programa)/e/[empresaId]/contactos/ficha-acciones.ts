'use server'
import { revalidatePath } from 'next/cache'
import type { z } from 'zod'
import type { Accion, Resultado } from '@/componentes/formulario'
import type { Contexto } from '@/db/conexion'
import { esquemaDireccion, esquemaPersona } from '@/modulos/contactos/esquema'
import { adjuntar, comprobarVies, guardarDireccion, guardarPersona, papeleraAdjunto, quitarDireccion, quitarPersona } from '@/modulos/contactos/ficha'
import { NoSePuede, SinPermiso } from '@/modulos/permisos/calculo'
import { conErrores, procesar } from '@/modulos/sesion/acciones'
import { exigirArea, exigirId } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

type Datos = Parameters<Accion>
const seguir = async (empresaId: string) => (await exigirArea(empresaId, 'ventas', 'cambiar')).contexto

async function hacer(fn: () => Promise<unknown>): Promise<Resultado> {
  try {
    await fn()
  } catch (e) {
    if (e instanceof NoSePuede || e instanceof SinPermiso) return { mensaje: e.message }
    throw e
  }
  revalidatePath('/', 'layout')
  return { ok: true }
}
async function guardar<E extends z.ZodType>(empresaId: string, esquema: E, datos: FormData, fn: (c: Contexto, v: z.output<E>) => Promise<unknown>) {
  const c = await seguir(empresaId)
  const r = await procesar(esquema, datos, async (v) => { await fn(c, v); return { ok: true } })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}

export async function persona(empresaId: string, contactoId: string, id: string | null, ...[, datos]: Datos): ReturnType<Accion> {
  return guardar(empresaId, esquemaPersona, datos, (c, v) => guardarPersona(c, exigirId(contactoId), id && exigirId(id), v))
}
export async function direccion(empresaId: string, contactoId: string, id: string | null, ...[, datos]: Datos): ReturnType<Accion> {
  return guardar(empresaId, esquemaDireccion, datos, (c, v) => guardarDireccion(c, exigirId(contactoId), id && exigirId(id), v))
}
export async function quitar(empresaId: string, contactoId: string, que: 'persona' | 'direccion', id: string) {
  const c = await seguir(empresaId)
  return hacer(() => (que === 'persona' ? quitarPersona : quitarDireccion)(c, exigirId(contactoId), exigirId(id)))
}
export async function archivo(empresaId: string, contactoId: string, ...[, datos]: Datos): ReturnType<Accion> {
  const c = await seguir(empresaId), a = datos.get('archivo')
  if (!(a instanceof File) || !a.size) return { errores: { archivo: t('ficha.archivoVacio') } }
  try {
    await adjuntar(c, exigirId(contactoId), a.name, Buffer.from(await a.arrayBuffer()))
  } catch (e) {
    if (e instanceof NoSePuede) return conErrores(new FormData(), { archivo: e.message })
    throw e
  }
  revalidatePath('/', 'layout')
  return { ok: true }
}
export async function papeleraArchivo(empresaId: string, contactoId: string, id: string, dentro: boolean) {
  const c = await seguir(empresaId)
  return hacer(() => papeleraAdjunto(c, exigirId(contactoId), exigirId(id), dentro))
}
export async function vies(empresaId: string, contactoId: string) {
  const c = await seguir(empresaId)
  return hacer(() => comprobarVies(c, exigirId(contactoId)))
}
