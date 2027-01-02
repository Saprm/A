'use server'
import { redirect } from 'next/navigation'
import type { Accion } from '@/componentes/formulario'
import { esquemaActivo, esquemaBaja } from '@/modulos/activos/esquema'
import { amortizar, darDeBaja, deshacerAmortizacion, deshacerBaja, eliminarActivo, guardarActivo } from '@/modulos/activos/servicio'
import { exigirId } from '@/modulos/sesion/servicio'
import { hacer, rellenar, seguir } from '../hacer'

export async function guardar(empresaId: string, id: string | null, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  let suyo = ''
  const r = await rellenar(empresaId, esquemaActivo, datos, async (c, v) => { suyo = await guardarActivo(c, id && exigirId(id), v) })
  if (r.ok) redirect(`/e/${empresaId}/contabilidad/activos/${suyo}`)
  return r
}
export const vender = async (empresaId: string, id: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> => rellenar(empresaId, esquemaBaja, datos, (c, v) => darDeBaja(c, exigirId(id), v))

export async function apuntar(empresaId: string, hasta: string, id?: string) { const c = await seguir(empresaId); return hacer(() => amortizar(c, hasta, id && exigirId(id))) }
export async function deshacer(empresaId: string, id: string) { const c = await seguir(empresaId); return hacer(() => deshacerAmortizacion(c, exigirId(id))) }
export async function volver(empresaId: string, id: string) { const c = await seguir(empresaId); return hacer(() => deshacerBaja(c, exigirId(id))) }
export async function eliminar(empresaId: string, id: string) { const c = await seguir(empresaId); return hacer(() => eliminarActivo(c, exigirId(id))) }
