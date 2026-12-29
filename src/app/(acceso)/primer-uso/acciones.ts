'use server'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import type { Accion } from '@/componentes/formulario'
import { procesar } from '@/modulos/sesion/acciones'
import { auth } from '@/modulos/sesion/auth'
import { invitacionValida } from '@/modulos/sesion/invitacion'
import { esquemaPropietario } from '@/modulos/usuarios/esquema'
import { crearPropietario, YaExiste } from '@/modulos/usuarios/servicio'
import { t } from '@/textos'

export const crearPrimerUsuario: Accion = async (_, datos) => {
  if (!invitacionValida(String(datos.get('invitacion') ?? ''))) return { mensaje: t('demostracion.sinInvitacion') }
  const r = await procesar(esquemaPropietario, datos, async (v) => {
    try {
      await crearPropietario(v)
    } catch (e) {
      if (e instanceof YaExiste) return { mensaje: t('primerUso.yaExiste') }
      throw e
    }
    await auth().api.signInEmail({ body: { email: v.email, password: v.clave }, headers: await headers() })
    return { ok: true }
  })
  if (r.ok) redirect('/')
  return r
}
