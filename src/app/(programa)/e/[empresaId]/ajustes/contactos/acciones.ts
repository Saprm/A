'use server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import type { Accion, Resultado } from '@/componentes/formulario'
import { crearCampo, quitarCampo } from '@/modulos/contactos/ficha'
import { TIPOS_CAMPO } from '@/modulos/contactos/tipos'
import { procesar } from '@/modulos/sesion/acciones'
import { exigirAjustes, exigirId } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

const esquema = z.object({ nombre: z.string().trim().min(1, t('errores.nombre')).max(60, t('errores.largo', { max: 60 })), tipo: z.enum(TIPOS_CAMPO) })

export async function crear(empresaId: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const { contexto } = await exigirAjustes(empresaId)
  const r = await procesar(esquema, datos, async (v) => { await crearCampo(contexto, v); return { ok: true, mensaje: t('camposPropios.creado') } })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}
export async function quitar(empresaId: string, id: string): Promise<Resultado> {
  const { contexto } = await exigirAjustes(empresaId)
  await quitarCampo(contexto, exigirId(id))
  revalidatePath('/', 'layout')
  return { ok: true }
}
