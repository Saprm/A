import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { cache } from 'react'
import { entorno } from '@/config/entorno'
import type { Contexto, ContextoUsuario } from '@/db/conexion'
import { obtenerEmpresa } from '@/modulos/empresas/servicio'
import { puedeGastos, puedeTodo, puedeVer, type Area } from '@/modulos/permisos/calculo'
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

/** Pantalla de un área. Va en el layout, por encima del hueco de carga, para responder 404 a quien no puede verla. */
export async function exigirArea(empresaId: string, area: Area, para: 'ver' | 'cambiar' = 'ver') {
  const s = await exigirEmpresa(empresaId)
  if (!(para === 'ver' ? puedeVer : puedeTodo)(s.rol, area)) notFound()
  return { ...s, cambia: puedeTodo(s.rol, area) }
}

/** Lo que solo tiene la contabilidad completa: asientos, cuentas, balances y cierre. Con la simplificada se llega a los libros. */
export async function exigirCompleta(empresaId: string, para: 'ver' | 'cambiar' = 'ver') {
  const s = await exigirArea(empresaId, 'contabilidad', para)
  if (s.empresa.modo === 'simplificada') redirect(`/e/${empresaId}/contabilidad/libros`)
  return s
}

/** Pantallas de gastos: también entra quien solo ve los suyos. `todo` es para pagar y ver los de los demás. */
export async function exigirGastos(empresaId: string, para: 'ver' | 'cambiar' = 'ver') {
  const s = await exigirEmpresa(empresaId)
  if (!puedeGastos(s.rol, para)) notFound()
  return { ...s, cambia: puedeGastos(s.rol, 'cambiar'), todo: puedeTodo(s.rol, 'gastos') }
}

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
/** Un identificador mal escrito en la dirección es una pantalla que no existe, no un fallo. */
export function exigirId(id: string) {
  if (!ID.test(id)) notFound()
  return id
}

/** Para las copias. En la versión de prueba no hay: allí no queda nada guardado en disco. */
export async function exigirPropietario() {
  const usuario = await exigirUsuario()
  if (!usuario.esPropietario || entorno.demostracion) notFound()
  return usuario
}
