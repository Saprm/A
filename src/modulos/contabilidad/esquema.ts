import { z } from 'zod'
import { leerNumero } from '@/modulos/dinero/calculo'
import { esFecha } from '@/modulos/dinero/fechas'
import { t } from '@/textos'
import { REGIMENES_IS } from './tipos'

const importe = z.string().max(40).transform((v, ctx) => {
  const n = leerNumero(v.trim() || '0')
  if (!n || n.decimalPlaces() > 2 || n.gt(1e12)) { ctx.addIssue({ code: 'custom', message: t('errores.importeAsiento') }); return z.NEVER }
  if (n.lt(0)) { ctx.addIssue({ code: 'custom', message: t('errores.importeNegativo') }); return z.NEVER }
  return BigInt(n.times(100).toFixed(0))
})
const cuenta = z.string().regex(/^\d{4,12}$/, t('errores.eligeCuenta'))
const concepto = z.string().trim().min(1, t('errores.conceptoAsiento')).max(300, t('errores.largo', { max: 300 }))
const nombre = z.string().trim().min(1, t('errores.nombre')).max(100, t('errores.largo', { max: 100 }))

export const esquemaAsiento = z.object({
  fecha: z.string().refine(esFecha, t('errores.fecha')), concepto,
  apuntes: z.array(z.object({ cuenta, debe: importe, haber: importe }).superRefine((a, ctx) => {
    if (!a.debe === !a.haber) ctx.addIssue({ code: 'custom', path: [a.debe ? 'haber' : 'debe'], message: t(a.debe ? 'errores.dosLados' : 'errores.sinImporte') })
  })).min(2, t('errores.dosCuentas')).max(200),
})
export type EntradaAsiento = z.input<typeof esquemaAsiento>
export type DatosAsiento = z.output<typeof esquemaAsiento>

/** Los importes de una plantilla pueden faltar: se ponen al usarla. */
export const esquemaPlantilla = z.object({ nombre, concepto: z.string().trim().max(300), apuntes: z.array(z.object({ cuenta, debe: z.string().max(40), haber: z.string().max(40) })).min(1, t('errores.dosCuentas')).max(200) })
export type DatosPlantilla = z.output<typeof esquemaPlantilla>

export const esquemaReabrir = z.object({ motivo: z.string().trim().min(3, t('errores.motivo')).max(500, t('errores.largo', { max: 500 })) })

// ─── Cierre del año ───

const conSigno = z.string().max(40).default('').transform((v, ctx) => {
  const n = leerNumero(v.trim() || '0')
  if (!n || n.decimalPlaces() > 2 || n.abs().gt(1e12)) { ctx.addIssue({ code: 'custom', message: t('errores.importeAsiento') }); return z.NEVER }
  return BigInt(n.times(100).toFixed(0))
})
const sinSigno = conSigno.refine((v) => v >= 0n, t('errores.importeNegativo'))
/** Los importes que se escriben en `v_30000000`, uno por cuenta. Los de sin rellenar valen cero. */
export const esquemaExistencias = z.record(z.string(), z.unknown()).transform((d, ctx) => Object.entries(d).filter(([k]) => /^v_\d{6,12}$/.test(k)).map(([k, v]) => {
  const r = sinSigno.safeParse(String(v))
  if (!r.success) { ctx.addIssue({ code: 'custom', path: [k], message: r.error.issues[0]!.message }); return z.NEVER }
  return { cuenta: k.slice(2), valor: r.data }
}))
export const esquemaImpuesto = z.object({
  ajustes: conSigno, bases: sinSigno, deducciones: sinSigno, regimen: z.enum(REGIMENES_IS),
  pct: z.string().max(10).default('').transform((v, ctx) => { const n = v.trim() ? leerNumero(v) : null; if (v.trim() && (!n || n.lt(0) || n.gt(40) || n.decimalPlaces() > 2)) { ctx.addIssue({ code: 'custom', message: t('errores.tipoInteres') }); return z.NEVER } return n?.toString() ?? null }),
})
export const esquemaReparto = z.object({ legal: sinSigno, perdidas: sinSigno, dividendos: sinSigno })
