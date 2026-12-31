'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { Accion, Resultado } from '@/componentes/formulario'
import { procesar } from '@/modulos/sesion/acciones'
import { exigirArea } from '@/modulos/sesion/servicio'
import { esquemaPrecio, esquemaTarifa } from '@/modulos/tarifas/esquema'
import { guardarTarifa, ponerPrecio, quitarPrecio, quitarTarifa } from '@/modulos/tarifas/servicio'
import { t } from '@/textos'

const seguir = async (empresaId: string) => (await exigirArea(empresaId, 'productos', 'cambiar')).contexto

export async function guardar(empresaId: string, id: string | null, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const c = await seguir(empresaId)
  const r = await procesar(esquemaTarifa, datos, async (v) => ({ ok: true, mensaje: t('comun.guardado'), creado: { id: await guardarTarifa(c, id, v) } }))
  if (r.ok) revalidatePath('/', 'layout')
  if (r.ok && !id) redirect(`/e/${empresaId}/productos/tarifas/${r.creado!.id}`)
  return r
}
export async function quitar(empresaId: string, id: string): Promise<Resultado> {
  await quitarTarifa(await seguir(empresaId), id)
  revalidatePath('/', 'layout')
  redirect(`/e/${empresaId}/productos/tarifas`)
}
export async function precio(empresaId: string, tarifaId: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const c = await seguir(empresaId)
  const r = await procesar(esquemaPrecio, datos, async (v) => { await ponerPrecio(c, tarifaId, v); return { ok: true } })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}
export async function sinPrecio(empresaId: string, id: string) {
  await quitarPrecio(await seguir(empresaId), id)
  revalidatePath('/', 'layout')
}
