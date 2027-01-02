'use server'
import { revalidatePath } from 'next/cache'
import type { Accion, Resultado } from '@/componentes/formulario'
import { esquemaTarjeta } from '@/modulos/compras/esquema'
import { cobrarTarjeta, guardarTarjeta } from '@/modulos/compras/tarjetas'
import { NoSePuede, SinPermiso } from '@/modulos/permisos/calculo'
import { procesar } from '@/modulos/sesion/acciones'
import { exigirArea, exigirId } from '@/modulos/sesion/servicio'
import { esquemaCobro } from '@/modulos/ventas/esquema'
import { t } from '@/textos'

const seguir = async (empresaId: string) => (await exigirArea(empresaId, 'gastos', 'cambiar')).contexto

export async function guardar(empresaId: string, id: string | null, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const c = await seguir(empresaId)
  const r = await procesar(esquemaTarjeta, datos, async (v) => { await guardarTarjeta(c, id && exigirId(id), v); return { ok: true } })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}

export async function activar(empresaId: string, id: string, activa: boolean): Promise<Resultado> {
  const c = await seguir(empresaId)
  try {
    await guardarTarjeta(c, exigirId(id), { activa: !!activa })
  } catch (e) {
    if (e instanceof NoSePuede || e instanceof SinPermiso) return { mensaje: e.message }
    throw e
  }
  revalidatePath('/', 'layout')
  return {}
}

export async function cobrar(empresaId: string, id: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const c = await seguir(empresaId)
  const r = await procesar(esquemaCobro.omit({ medio: true }), datos, async (v) => { await cobrarTarjeta(c, exigirId(id), v); return { ok: true, mensaje: t('tarjetas.cobrada') } })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}
