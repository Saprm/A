'use server'
import { revalidatePath } from 'next/cache'
import type { Accion, Resultado } from '@/componentes/formulario'
import { esquemaCorreo } from '@/modulos/correo/esquema'
import { guardarCorreo, probarCorreo, quitarCorreo } from '@/modulos/correo/servicio'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { procesar } from '@/modulos/sesion/acciones'
import { exigirAjustes } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

export async function guardar(empresaId: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const { contexto } = await exigirAjustes(empresaId)
  const r = await procesar(esquemaCorreo, datos, async (v) => { await guardarCorreo(contexto, v); return { ok: true, mensaje: t('correo.guardado') } })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}
export async function probar(empresaId: string): Promise<Resultado> {
  const { contexto } = await exigirAjustes(empresaId)
  try {
    return { ok: true, mensaje: t('correo.probado', { direccion: await probarCorreo(contexto) }) }
  } catch (e) {
    if (e instanceof NoSePuede) return { mensaje: e.message }
    throw e
  }
}
export async function quitar(empresaId: string): Promise<Resultado> {
  const { contexto } = await exigirAjustes(empresaId)
  await quitarCorreo(contexto)
  revalidatePath('/', 'layout')
  return { ok: true }
}
