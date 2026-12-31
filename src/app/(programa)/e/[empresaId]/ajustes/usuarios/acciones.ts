'use server'
import { revalidatePath } from 'next/cache'
import type { Resultado } from '@/componentes/formulario'
import { SinPermiso } from '@/modulos/permisos/calculo'
import { procesar } from '@/modulos/sesion/acciones'
import { exigirAjustes } from '@/modulos/sesion/servicio'
import { esquemaMiembro, esquemaRol } from '@/modulos/usuarios/esquema'
import { anadirMiembro, cambiarRol, quitarMiembro, UltimoAdministrador, YaExiste } from '@/modulos/usuarios/servicio'
import { t } from '@/textos'

export type ResultadoAlta = Resultado & { alta?: { nombre: string; clave: string | null } }

export async function anadir(empresaId: string, _: Resultado, datos: FormData): Promise<ResultadoAlta> {
  const { contexto } = await exigirAjustes(empresaId)
  let alta: ResultadoAlta['alta']
  const r = await procesar(esquemaMiembro, datos, async (v) => {
    try {
      alta = { nombre: v.nombre, clave: (await anadirMiembro(contexto, v)).clave }
      return { ok: true }
    } catch (e) {
      if (e instanceof YaExiste) return { errores: { email: t('usuarios.yaMiembro') } }
      throw e
    }
  })
  if (r.ok) revalidatePath('/', 'layout')
  return { ...r, alta }
}

async function explicar(fn: () => Promise<unknown>, mensaje: string): Promise<Resultado> {
  try {
    await fn()
    revalidatePath('/', 'layout')
    return { ok: true, mensaje }
  } catch (e) {
    if (e instanceof UltimoAdministrador) return { mensaje: t('usuarios.ultimoAdmin') }
    if (e instanceof SinPermiso) return { mensaje: t('errores.sinPermiso') }
    throw e
  }
}

export async function cambiar(empresaId: string, usuarioId: string, rol: string) {
  const { contexto } = await exigirAjustes(empresaId)
  const nuevo = esquemaRol.parse(rol)
  return explicar(() => cambiarRol(contexto, String(usuarioId), nuevo), t('usuarios.rolCambiado'))
}

export async function quitar(empresaId: string, usuarioId: string) {
  const { contexto } = await exigirAjustes(empresaId)
  return explicar(() => quitarMiembro(contexto, String(usuarioId)), t('usuarios.quitado'))
}
