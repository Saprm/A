'use server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import type { Accion } from '@/componentes/formulario'
import { anadirCuenta } from '@/modulos/contabilidad/servicio'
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
