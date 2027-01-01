'use server'
import { revalidatePath } from 'next/cache'
import type { Resultado } from '@/componentes/formulario'
import { papeleraGasto } from '@/modulos/compras/servicio'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { exigirGastos, exigirId } from '@/modulos/sesion/servicio'

/** A la papelera, sin salir de la lista. */
export async function descartar(empresaId: string, id: string): Promise<Resultado> {
  const { contexto } = await exigirGastos(empresaId, 'cambiar')
  try {
    await papeleraGasto(contexto, exigirId(id), true)
  } catch (e) {
    if (e instanceof NoSePuede) return { mensaje: e.message }
    throw e
  }
  revalidatePath('/', 'layout')
  return { ok: true }
}
