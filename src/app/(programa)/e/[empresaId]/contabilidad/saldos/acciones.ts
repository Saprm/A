'use server'
import type { Resultado } from '@/componentes/formulario'
import { guardarApertura } from '@/modulos/contabilidad/apertura'
import { pasarACompleta } from '@/modulos/contabilidad/modo'
import type { Contexto } from '@/db/conexion'
import { esquemaAsiento, type DatosAsiento, type EntradaAsiento } from '@/modulos/contabilidad/esquema'
import { t } from '@/textos'
import { hacer, seguir } from '../hacer'

type Guardar = (c: Contexto, d: DatosAsiento, nombres: Record<string, string>) => Promise<unknown>
async function con(fn: Guardar, empresaId: string, nombres: Record<string, string>, datos: EntradaAsiento): Promise<Resultado> {
  const c = await seguir(empresaId), v = esquemaAsiento.safeParse({ ...datos, concepto: t('saldos.concepto') })
  if (!v.success) return { mensaje: t('comun.revisa'), errores: Object.fromEntries(v.error.issues.map((i) => [i.path.join('.'), i.message]).reverse()) }
  return hacer(() => fn(c, v.data, Object.fromEntries(Object.entries(nombres).filter(([k, x]) => /^\d{1,12}$/.test(k) && typeof x === 'string'))))
}
export async function guardar(empresaId: string, nombres: Record<string, string>, _: string | null, datos: EntradaAsiento) { return con(guardarApertura, empresaId, nombres, datos) }
/** De la contabilidad simplificada a la completa. */
export async function guardarYPasar(empresaId: string, nombres: Record<string, string>, _: string | null, datos: EntradaAsiento) { return con(pasarACompleta, empresaId, nombres, datos) }
