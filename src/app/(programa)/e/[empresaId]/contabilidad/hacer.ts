import { revalidatePath } from 'next/cache'
import type { z } from 'zod'
import type { Resultado } from '@/componentes/formulario'
import type { Contexto } from '@/db/conexion'
import { NoSePuede, SinPermiso } from '@/modulos/permisos/calculo'
import { procesar } from '@/modulos/sesion/acciones'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

export const seguir = async (empresaId: string) => (await exigirArea(empresaId, 'contabilidad', 'cambiar')).contexto

/** Para los botones: lo que no se puede se explica, y si sale bien se pintan otra vez las cifras. */
export async function hacer(fn: () => Promise<unknown>): Promise<Resultado> {
  try {
    await fn()
  } catch (e) {
    if (e instanceof NoSePuede) return { mensaje: e.message, ...(e.campo ? { errores: { [e.campo]: e.message } } : {}) }
    if (e instanceof SinPermiso) return { mensaje: t('errores.sinPermiso') }
    throw e
  }
  revalidatePath('/', 'layout')
  return { ok: true }
}

/** Lo mismo para un formulario. */
export async function rellenar<E extends z.ZodType>(empresaId: string, esquema: E, datos: FormData, fn: (c: Contexto, v: z.output<E>) => Promise<unknown>): Promise<Resultado> {
  const c = await seguir(empresaId), r = await procesar(esquema, datos, async (v) => { await fn(c, v); return { ok: true } })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}
