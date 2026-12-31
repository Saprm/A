import type { z } from 'zod'
import type { Resultado } from '@/componentes/formulario'
import { NoSePuede, SinPermiso } from '@/modulos/permisos/calculo'
import { t } from '@/textos'

const texto = (d: FormData) => Object.fromEntries([...d].filter(([k]) => !k.startsWith('$')).map(([k, v]) => [k, String(v)]))

/** Lo escrito se devuelve para no perderlo, salvo contraseñas y códigos. */
function devolver(d: FormData) {
  return Object.fromEntries(Object.entries(texto(d)).filter(([k]) => !/clave|repetir|actual|codigo$/i.test(k)))
}

export function conErrores(d: FormData, errores: Record<string, string>): Resultado {
  return { errores, mensaje: t('comun.revisa'), valores: devolver(d) }
}

/** Valida el formulario y ejecuta. Los fallos esperados se explican; los demás suben. */
export async function procesar<E extends z.ZodType>(esquema: E, d: FormData, fn: (v: z.output<E>) => Promise<Resultado>): Promise<Resultado> {
  const v = esquema.safeParse(texto(d))
  if (!v.success) {
    const errores: Record<string, string> = {}
    for (const i of v.error.issues) errores[String(i.path[0])] ??= i.message
    return conErrores(d, errores)
  }
  try {
    const r = await fn(v.data)
    return r.ok ? r : { valores: devolver(d), ...r }
  } catch (e) {
    if (e instanceof SinPermiso) return { mensaje: t('errores.sinPermiso'), valores: devolver(d) }
    if (e instanceof NoSePuede) return e.campo ? conErrores(d, { [e.campo]: e.message }) : { mensaje: e.message, valores: devolver(d) }
    throw e
  }
}
