'use server'
import type { Accion } from '@/componentes/formulario'
import { esquemaEtiqueta, esquemaGrupo } from '@/modulos/etiquetas/esquema'
import { borrarEtiqueta, borrarGrupo, cambiarGrupo, crearGrupo, guardarEtiqueta } from '@/modulos/etiquetas/servicio'
import { exigirId } from '@/modulos/sesion/servicio'
import { hacer, rellenar, seguir } from '../hacer'

type R = ReturnType<Accion>
type P = Parameters<Accion>
export const nuevoGrupo = async (empresaId: string, ...[, datos]: P): R => rellenar(empresaId, esquemaGrupo, datos, (c, v) => crearGrupo(c, v))
export const renombrarGrupo = async (empresaId: string, id: string, ...[, datos]: P): R => rellenar(empresaId, esquemaEtiqueta, datos, (c, v) => cambiarGrupo(c, exigirId(id), v.nombre))
export const guardar = async (empresaId: string, grupoId: string, id: string | null, ...[, datos]: P): R => rellenar(empresaId, esquemaEtiqueta, datos, (c, v) => guardarEtiqueta(c, exigirId(grupoId), id && exigirId(id), v))
export async function activar(empresaId: string, grupoId: string, id: string, activa: boolean) { const c = await seguir(empresaId); return hacer(() => guardarEtiqueta(c, exigirId(grupoId), exigirId(id), { activa })) }
export async function borrar(empresaId: string, id: string) { const c = await seguir(empresaId); return hacer(() => borrarEtiqueta(c, exigirId(id))) }
export async function quitarGrupo(empresaId: string, id: string) { const c = await seguir(empresaId); return hacer(() => borrarGrupo(c, exigirId(id))) }
