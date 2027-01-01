'use server'
import { revalidatePath } from 'next/cache'
import type { Accion, Resultado } from '@/componentes/formulario'
import { esquemaEmpleado } from '@/modulos/compras/esquema'
import { euros } from '@/modulos/dinero/calculo'
import { anularReembolso, devolver, guardarEmpleado } from '@/modulos/empleados/servicio'
import { NoSePuede, SinPermiso } from '@/modulos/permisos/calculo'
import { procesar } from '@/modulos/sesion/acciones'
import { exigirArea, exigirId } from '@/modulos/sesion/servicio'
import { esquemaCobro } from '@/modulos/ventas/esquema'
import { t } from '@/textos'

const seguir = async (empresaId: string) => (await exigirArea(empresaId, 'gastos', 'cambiar')).contexto

/** Añade una persona o cambia sus datos. También se usa dentro de un gasto, que se está escribiendo: por eso no avisa a las demás pantallas al crearla. */
export async function guardarPersona(empresaId: string, id: string | null, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const c = await seguir(empresaId)
  const r = await procesar(esquemaEmpleado, datos, async (v) => ({ ok: true, creado: { id: await guardarEmpleado(c, id && exigirId(id), v) }, valores: { nombre: v.nombre } }))
  if (r.ok && id) revalidatePath('/', 'layout')
  return r
}

export async function devolverDinero(empresaId: string, id: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const c = await seguir(empresaId)
  const r = await procesar(esquemaCobro, datos, async (v) => {
    const { queda } = await devolver(c, exigirId(id), v)
    return { ok: true, mensaje: queda ? t('devolver.quedan', { saldo: euros(queda) }) : t('devolver.hecho') }
  })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}

export async function anularDevolucion(empresaId: string, id: string): Promise<Resultado> {
  const c = await seguir(empresaId)
  try {
    await anularReembolso(c, exigirId(id))
  } catch (e) {
    if (e instanceof NoSePuede || e instanceof SinPermiso) return { mensaje: e.message }
    throw e
  }
  revalidatePath('/', 'layout')
  return { ok: true }
}
