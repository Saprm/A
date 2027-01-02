'use server'
import { redirect } from 'next/navigation'
import type { Accion } from '@/componentes/formulario'
import { hoy } from '@/modulos/dinero/fechas'
import { esquemaCuota, esquemaMovimiento, esquemaNombre, esquemaPrestamo, esquemaRevision } from '@/modulos/prestamos/esquema'
import { cambiarNombre, crearPrestamo, deshacerCuota, deshacerMovimiento, eliminarPrestamo, moverPoliza, pagarCuota, pasarACorto, revisarTipo } from '@/modulos/prestamos/servicio'
import { exigirId } from '@/modulos/sesion/servicio'
import { hacer, rellenar, seguir } from '../hacer'

type R = ReturnType<Accion>
type P = Parameters<Accion>
export async function crear(empresaId: string, ...[, datos]: P): R {
  let id = ''
  const r = await rellenar(empresaId, esquemaPrestamo, datos, async (c, v) => { id = await crearPrestamo(c, v) })
  if (r.ok) redirect(`/e/${empresaId}/contabilidad/prestamos/${id}`)
  return r
}
export const pagar = async (empresaId: string, id: string, ...[, datos]: P): R => rellenar(empresaId, esquemaCuota, datos, (c, v) => pagarCuota(c, exigirId(id), v))
export const revisar = async (empresaId: string, id: string, ...[, datos]: P): R => rellenar(empresaId, esquemaRevision, datos, (c, v) => revisarTipo(c, exigirId(id), v))
export const mover = async (empresaId: string, id: string, ...[, datos]: P): R => rellenar(empresaId, esquemaMovimiento, datos, (c, v) => moverPoliza(c, exigirId(id), v))
export const renombrar = async (empresaId: string, id: string, ...[, datos]: P): R => rellenar(empresaId, esquemaNombre, datos, (c, v) => cambiarNombre(c, exigirId(id), v.nombre))

export async function deshacer(empresaId: string, id: string) { const c = await seguir(empresaId); return hacer(() => deshacerCuota(c, exigirId(id))) }
export async function deshacerUno(empresaId: string, id: string, asientoId: string) { const c = await seguir(empresaId); return hacer(() => deshacerMovimiento(c, exigirId(id), exigirId(asientoId))) }
export async function pasar(empresaId: string, id: string) { const c = await seguir(empresaId); return hacer(() => pasarACorto(c, hoy(), exigirId(id))) }
export async function eliminar(empresaId: string, id: string) { const c = await seguir(empresaId); return hacer(() => eliminarPrestamo(c, exigirId(id))) }
