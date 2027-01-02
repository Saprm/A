'use server'
import type { Resultado } from '@/componentes/formulario'
import { guardarApertura } from '@/modulos/contabilidad/apertura'
import { esquemaAsiento, type EntradaAsiento } from '@/modulos/contabilidad/esquema'
import { t } from '@/textos'
import { hacer, seguir } from '../hacer'

export async function guardar(empresaId: string, nombres: Record<string, string>, _: string | null, datos: EntradaAsiento): Promise<Resultado> {
  const c = await seguir(empresaId), v = esquemaAsiento.safeParse({ ...datos, concepto: t('saldos.concepto') })
  if (!v.success) return { mensaje: t('comun.revisa'), errores: Object.fromEntries(v.error.issues.map((i) => [i.path.join('.'), i.message]).reverse()) }
  return hacer(() => guardarApertura(c, v.data, Object.fromEntries(Object.entries(nombres).filter(([k, x]) => /^\d{1,12}$/.test(k) && typeof x === 'string'))))
}
