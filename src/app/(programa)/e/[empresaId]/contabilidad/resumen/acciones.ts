'use server'
import { revalidatePath } from 'next/cache'
import type { Accion, Resultado } from '@/componentes/formulario'
import { esquemaReabrir } from '@/modulos/contabilidad/esquema'
import { cerrarMes, reabrirMes } from '@/modulos/contabilidad/meses'
import { esFecha } from '@/modulos/dinero/fechas'
import { NoSePuede, SinPermiso } from '@/modulos/permisos/calculo'
import { procesar } from '@/modulos/sesion/acciones'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

export async function cerrar(empresaId: string, mes: string): Promise<Resultado> {
  const { contexto } = await exigirArea(empresaId, 'contabilidad', 'cambiar')
  if (!esFecha(mes)) return { mensaje: t('errores.fecha') }
  try {
    await cerrarMes(contexto, mes)
  } catch (e) {
    if (e instanceof NoSePuede || e instanceof SinPermiso) return { mensaje: e.message }
    throw e
  }
  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function reabrir(empresaId: string, mes: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const { contexto } = await exigirArea(empresaId, 'contabilidad', 'cambiar')
  if (!esFecha(mes)) return { mensaje: t('errores.fecha') }
  const r = await procesar(esquemaReabrir, datos, async (v) => { await reabrirMes(contexto, mes, v.motivo); return { ok: true } })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}
