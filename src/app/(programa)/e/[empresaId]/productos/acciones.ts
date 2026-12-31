'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { Accion } from '@/componentes/formulario'
import { esquemaProducto } from '@/modulos/productos/esquema'
import { crearProducto, editarProducto, papeleraProducto } from '@/modulos/productos/servicio'
import { procesar } from '@/modulos/sesion/acciones'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

export async function guardar(empresaId: string, id: string | null, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const { contexto } = await exigirArea(empresaId, 'productos', 'cambiar')
  const r = await procesar(esquemaProducto, datos, async (v) => {
    if (id) await editarProducto(contexto, id, v)
    else await crearProducto(contexto, v)
    return { ok: true, mensaje: t('comun.guardado') }
  })
  if (r.ok) revalidatePath('/', 'layout')
  if (r.ok && !id) redirect(`/e/${empresaId}/productos`)
  return r
}
export async function papelera(empresaId: string, id: string, dentro: boolean) {
  const { contexto } = await exigirArea(empresaId, 'productos', 'cambiar')
  await papeleraProducto(contexto, id, dentro)
  revalidatePath('/', 'layout')
  if (dentro) redirect(`/e/${empresaId}/productos`)
}
