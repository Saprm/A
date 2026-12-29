'use server'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import type { Accion } from '@/componentes/formulario'
import { clave } from '@/modulos/usuarios/esquema'
import { claveCambiada } from '@/modulos/usuarios/servicio'
import { t } from '@/textos'
import { conErrores, procesar } from './acciones'
import { auth } from './auth'
import { sesionActual } from './servicio'

const esquema = z.object({ actual: z.string().min(1, t('errores.claveActual')), clave, repetir: z.string() })
  .refine((v) => v.clave === v.repetir, { path: ['repetir'], message: t('errores.repetir') })
  .refine((v) => v.clave !== v.actual, { path: ['clave'], message: t('errores.claveIgual') })

/** Cambia la contraseña y cierra las demás sesiones. Vale también para la contraseña temporal. */
export const cambiarClave: Accion = async (_, datos) => {
  const s = await sesionActual()
  if (!s) redirect('/entrar')
  const r = await procesar(esquema, datos, async (v) => {
    const cabeceras = await headers()
    // Se comprueba aparte para distinguir una contraseña equivocada de cualquier otro fallo
    const bien = await auth().api.verifyPassword({ body: { password: v.actual }, headers: cabeceras }).catch(() => null)
    if (!bien?.status) return conErrores(datos, { actual: t('errores.claveActual') })
    await auth().api.changePassword({ body: { currentPassword: v.actual, newPassword: v.clave, revokeOtherSessions: true }, headers: cabeceras })
    await claveCambiada(s.user.id)
    return { ok: true, mensaje: t('cuenta.claveHecho') }
  })
  if (r.ok && s.user.debeCambiarClave) redirect('/')
  return r
}
