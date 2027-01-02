'use server'
import { revalidatePath } from 'next/cache'
import type { Accion, Resultado } from '@/componentes/formulario'
import { esquemaAsiento, esquemaPlantilla, type DatosPlantilla, type EntradaAsiento } from '@/modulos/contabilidad/esquema'
import { borrarPlantilla, cambiarIngreso as cambiar, deshacerManual, guardarManual, guardarPlantilla } from '@/modulos/contabilidad/manuales'
import { NoSePuede, SinPermiso } from '@/modulos/permisos/calculo'
import { exigirArea, exigirId } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

const seguir = async (empresaId: string) => (await exigirArea(empresaId, 'contabilidad', 'cambiar')).contexto

async function hacer(fn: () => Promise<unknown>): Promise<Resultado> {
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

export async function guardar(empresaId: string, id: string | null, datos: EntradaAsiento): Promise<Resultado> {
  const c = await seguir(empresaId), v = esquemaAsiento.safeParse(datos)
  if (!v.success) return { mensaje: t('comun.revisa'), errores: Object.fromEntries(v.error.issues.map((i) => [i.path.join('.'), i.message]).reverse()) }
  return hacer(() => guardarManual(c, id && exigirId(id), v.data))
}

export async function deshacer(empresaId: string, id: string) {
  const c = await seguir(empresaId)
  return hacer(() => deshacerManual(c, exigirId(id)))
}

export async function cambiarIngreso(empresaId: string, asientoId: string, de: string, a: string) {
  const c = await seguir(empresaId)
  return hacer(() => cambiar(c, exigirId(asientoId), de, a))
}

export async function crearPlantilla(empresaId: string, resto: Omit<DatosPlantilla, 'nombre'>, ...[, datos]: Parameters<Accion>): Promise<Resultado> {
  const c = await seguir(empresaId), nombre = String(datos.get('nombre') ?? ''), v = esquemaPlantilla.safeParse({ ...resto, nombre })
  if (!v.success) return { errores: { nombre: v.error.issues[0]!.message }, valores: { nombre } }
  return hacer(() => guardarPlantilla(c, v.data))
}

export async function quitarPlantilla(empresaId: string, id: string) {
  const c = await seguir(empresaId)
  return hacer(() => borrarPlantilla(c, exigirId(id)))
}
