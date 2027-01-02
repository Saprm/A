'use server'
import type { Accion } from '@/componentes/formulario'
import { esquemaIngreso, esquemaProvision } from '@/modulos/libros/esquema'
import { anotarIngreso, guardarProvision, quitarIngreso, quitarProvision } from '@/modulos/libros/servicio'
import { exigirId } from '@/modulos/sesion/servicio'
import { hacer, rellenar, seguir } from '../hacer'

type P = Parameters<Accion>
export const provision = async (empresaId: string, ...[, datos]: P) => rellenar(empresaId, esquemaProvision, datos, (c, v) => guardarProvision(c, null, v))
export const ingreso = async (empresaId: string, ...[, datos]: P) => rellenar(empresaId, esquemaIngreso, datos, anotarIngreso)
export async function quitar(empresaId: string, que: 'provision' | 'ingreso', id: string) { const c = await seguir(empresaId); return hacer(async () => (que === 'provision' ? quitarProvision : quitarIngreso)(c, exigirId(id))) }
