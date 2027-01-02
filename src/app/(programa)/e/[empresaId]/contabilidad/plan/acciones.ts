'use server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import type { Accion, Resultado } from '@/componentes/formulario'
import { anadirCuenta, cambiarCuenta } from '@/modulos/contabilidad/servicio'
import { NoSePuede, SinPermiso } from '@/modulos/permisos/calculo'
import { procesar } from '@/modulos/sesion/acciones'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

const esquema = z.object({ codigo: z.string().trim().regex(/^\d+$/, t('errores.cuenta')), nombre: z.string().trim().min(1, t('errores.nombre')).max(200, t('errores.largo', { max: 200 })) })

export async function anadir(empresaId: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const { contexto } = await exigirArea(empresaId, 'contabilidad', 'cambiar')
  const r = await procesar(esquema, datos, async (v) => { await anadirCuenta(contexto, v); return { ok: true, mensaje: t('cuentas.hecho') } })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}

export async function renombrar(empresaId: string, codigo: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const { contexto } = await exigirArea(empresaId, 'contabilidad', 'cambiar')
  const r = await procesar(esquema.pick({ nombre: true }), datos, async (v) => { await cambiarCuenta(contexto, codigo, v); return { ok: true } })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}

export async function activar(empresaId: string, codigo: string, activa: boolean): Promise<Resultado> {
  const { contexto } = await exigirArea(empresaId, 'contabilidad', 'cambiar')
  try {
    await cambiarCuenta(contexto, codigo, { activa: !!activa })
  } catch (e) {
    if (e instanceof NoSePuede || e instanceof SinPermiso) return { mensaje: e.message }
    throw e
  }
  revalidatePath('/', 'layout')
  return {}
}
