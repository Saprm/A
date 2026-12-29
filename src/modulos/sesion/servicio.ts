import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { cache } from 'react'
import { entorno } from '@/config/entorno'
import type { Contexto, ContextoUsuario } from '@/db/conexion'
import { obtenerEmpresa } from '@/modulos/empresas/servicio'
import { puedeTodo } from '@/modulos/permisos/calculo'
import { auth } from './auth'

export const sesionActual = cache(async () => auth().api.getSession({ headers: await headers() }))

/** Persona conectada. Si no la hay, lleva a la pantalla de entrada. */
export const exigirUsuario = cache(async () => {
  const s = await sesionActual()
  if (!s) redirect('/entrar')
  if (s.user.debeCambiarClave) redirect('/cambiar-clave')
  // La especificación lo exige para todos en cuanto el programa está en internet
  if (entorno.demostracion && !s.user.twoFactorEnabled) redirect('/activar-dos-pasos')
  return s.user
})

export async function contextoUsuario(): Promise<ContextoUsuario> {
  return { usuarioId: (await exigirUsuario()).id, origen: 'web' }
}

/** Empresa de la dirección de la página, solo si la persona pertenece a ella. */
export const exigirEmpresa = cache(async (empresaId: string) => {
  const usuario = await exigirUsuario()
  const contexto: Contexto = { usuarioId: usuario.id, empresaId, origen: 'web' }
  const empresa = await obtenerEmpresa(contexto)
  if (!empresa || empresa.eliminadoEn) notFound()
  return { usuario, contexto, empresa, rol: empresa.rol }
})

export async function exigirAjustes(empresaId: string) {
  const s = await exigirEmpresa(empresaId)
  if (!puedeTodo(s.rol, 'ajustes')) notFound()
  return s
}

/** Para las copias. En la versión de prueba no hay: allí no queda nada guardado en disco. */
export async function exigirPropietario() {
  const usuario = await exigirUsuario()
  if (!usuario.esPropietario || entorno.demostracion) notFound()
  return usuario
}
