'use server'
import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import QRCode from 'qrcode'
import { z } from 'zod'
import type { Accion } from '@/componentes/formulario'
import { procesar } from '@/modulos/sesion/acciones'
import { auth } from '@/modulos/sesion/auth'
import { exigirUsuario, sesionActual } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

export const cambiarNombre: Accion = async (_, datos) => {
  await exigirUsuario()
  const esquema = z.object({ nombre: z.string().trim().min(1, t('errores.nombre')).max(100, t('errores.largo', { max: 100 })) })
  const r = await procesar(esquema, datos, async (v) => {
    await auth().api.updateUser({ body: { name: v.nombre }, headers: await headers() })
    return { ok: true, mensaje: t('comun.guardado') }
  })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}

/** El dibujo se genera aquí: la clave no sale de este ordenador. */
export async function dibujarQr(uri: string) {
  // No exigirUsuario: en internet se llega aquí justo antes de tener activados los dos pasos
  if (!(await sesionActual())) redirect('/entrar')
  if (!uri.startsWith('otpauth://') || uri.length > 500) throw new Error('Dirección no válida')
  return QRCode.toDataURL(uri, { width: 440, margin: 2 })
}
