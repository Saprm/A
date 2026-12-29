'use server'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import type { Accion } from '@/componentes/formulario'
import { procesar } from '@/modulos/sesion/acciones'
import { auth } from '@/modulos/sesion/auth'
import { esquemaPropietario } from '@/modulos/usuarios/esquema'
import { crearPropietario, YaExiste } from '@/modulos/usuarios/servicio'
import { t } from '@/textos'

export const crearPrimerUsuario: Accion = async (_, datos) => {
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
