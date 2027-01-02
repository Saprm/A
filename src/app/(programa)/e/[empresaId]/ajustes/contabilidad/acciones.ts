'use server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { hacer } from '../../contabilidad/hacer'
import type { Accion } from '@/componentes/formulario'
import { codigoError } from '@/db/conexion'
import { pasarASimplificada } from '@/modulos/contabilidad/modo'
import { editarPlan } from '@/modulos/empresas/servicio'
import { procesar } from '@/modulos/sesion/acciones'
import { exigirAjustes } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

const esquema = z.object({ plan: z.enum(['pymes', 'normal']), longitudCuenta: z.coerce.number().int().min(6).max(12) })

export async function guardarPlan(empresaId: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const { contexto } = await exigirAjustes(empresaId)
  const r = await procesar(esquema, datos, async (v) => {
    try {
      await editarPlan(contexto, v)
    } catch (e) {
      if (codigoError(e) === 'CU006') return { mensaje: t('ajustesContabilidad.enUso') }
      throw e
    }
    return { ok: true, mensaje: t('comun.guardado') }
  })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}

export async function simplificar(empresaId: string) { const { contexto } = await exigirAjustes(empresaId); return hacer(() => pasarASimplificada(contexto)) }
