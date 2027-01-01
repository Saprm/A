'use server'
import { revalidatePath } from 'next/cache'
import type { Resultado } from '@/componentes/formulario'
import { NoSePuede, SinPermiso } from '@/modulos/permisos/calculo'
import { pausarRecurrente, quitarRecurrente } from '@/modulos/recurrentes/servicio'
import { exigirArea, exigirId } from '@/modulos/sesion/servicio'

async function hacer(empresaId: string, id: string, fn: (c: Awaited<ReturnType<typeof exigirArea>>['contexto'], id: string) => Promise<unknown>): Promise<Resultado> {
  const { contexto } = await exigirArea(empresaId, 'gastos', 'cambiar')
  try {
    await fn(contexto, exigirId(id))
  } catch (e) {
    if (e instanceof NoSePuede || e instanceof SinPermiso) return { mensaje: e.message }
    throw e
  }
  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function pausar(empresaId: string, id: string, si: boolean) { return hacer(empresaId, id, (c, x) => pausarRecurrente(c, x, si)) }
export async function quitar(empresaId: string, id: string) { return hacer(empresaId, id, quitarRecurrente) }
