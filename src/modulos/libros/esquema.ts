import { z } from 'zod'
import { leerNumero } from '@/modulos/dinero/calculo'
import { esFecha, hoy } from '@/modulos/dinero/fechas'
import { t } from '@/textos'

const importe = z.string().max(40).default('').transform((v, ctx) => {
  const n = leerNumero(v.trim())
  if (!n || n.lte(0) || n.decimalPlaces() > 2 || n.gt(1e12)) { ctx.addIssue({ code: 'custom', message: t('errores.importeAsiento') }); return z.NEVER }
  return BigInt(n.times(100).toFixed(0))
})
const comun = { fecha: z.string().refine(esFecha, t('errores.fecha')).refine((v) => v <= hoy(), t('libros.futuro')), importe, concepto: z.string().trim().min(1, t('errores.conceptoAsiento')).max(300, t('errores.largo', { max: 300 })) }
export const esquemaProvision = z.object({ ...comun, contactoId: z.uuid(t('libros.eligeCliente')), factura: z.string().trim().max(60, t('errores.largo', { max: 60 })).default('').transform((v) => v || null) })
export type DatosProvision = z.output<typeof esquemaProvision>
export const esquemaIngreso = z.object({ ...comun, tipo: z.enum(['subvencion', 'otro']) })
export type DatosIngreso = z.output<typeof esquemaIngreso>
