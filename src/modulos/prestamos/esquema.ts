import { z } from 'zod'
import { leerNumero } from '@/modulos/dinero/calculo'
import { esFecha } from '@/modulos/dinero/fechas'
import { t } from '@/textos'
import { CADA, CLASES_PRESTAMO } from './tipos'

const fecha = z.string().refine(esFecha, t('errores.fecha'))
const centimos = (cero: boolean) => z.string().max(40).default('').transform((v, ctx) => {
  const n = leerNumero(v || '0')
  if (!n || n.lt(0) || n.decimalPlaces() > 2 || n.gt(1e10) || (!cero && n.isZero())) { ctx.addIssue({ code: 'custom', message: t(cero ? 'errores.importeAsiento' : 'errores.importe') }); return z.NEVER }
  return BigInt(n.times(100).toFixed(0))
})
const interes = z.string().max(20).default('').transform((v, ctx) => {
  const n = leerNumero(v || '0')
  if (!n || n.lt(0) || n.gt(50) || n.decimalPlaces() > 4) { ctx.addIssue({ code: 'custom', message: t('errores.tipoInteres') }); return z.NEVER }
  return n.toString()
})
const entero = (min: number, max: number, error: string) => z.string().max(10).default('').transform((v, ctx) => {
  const n = v.trim() === '' ? 0 : Number(v)
  if (!Number.isInteger(n) || n < min || n > max) { ctx.addIssue({ code: 'custom', message: error }); return z.NEVER }
  return n
})
const nombre = z.string().trim().min(1, t('errores.nombre')).max(100, t('errores.largo', { max: 100 }))
const cuenta = z.string().regex(/^\d{0,12}$/).default('').transform((v) => v || null)

export const esquemaPrestamo = z.object({
  clase: z.enum(CLASES_PRESTAMO), nombre, importe: centimos(false), fecha, tipoInteres: interes, comision: centimos(true),
  cuotas: z.string().default(''), primera: z.string().default(''), cada: z.string().default('1'), carencia: entero(0, 120, t('errores.carencia')), /** De una póliza. */ vence: z.string().default(''),
  /** El dinero ya entró antes de empezar con el programa: está en los saldos iniciales. */ yaEstaba: z.string().optional().transform((v) => v === 'on'), cuentaCorto: cuenta, cuentaLargo: cuenta,
}).transform((v, ctx) => {
  const falla = (campo: string, message: string) => ctx.addIssue({ code: 'custom', path: [campo], message }), n = Number(v.cuotas), cada = Number(v.cada)
  if (v.comision >= v.importe) falla('comision', t('errores.comision'))
  if (v.clase === 'poliza') { if (!esFecha(v.vence) || v.vence <= v.fecha) falla('vence', t('errores.fecha')) }
  else {
    if (!v.cuotas.trim() || !Number.isInteger(n) || n < 1 || n > 600) falla('cuotas', t('errores.cuotas'))
    if (!esFecha(v.primera) || v.primera < v.fecha) falla('primera', t('errores.primeraCuota'))
    if (!(CADA as readonly number[]).includes(cada)) falla('cada', t('errores.cuotas'))
    if (v.carencia >= n) falla('carencia', t('errores.carencia'))
  }
  return { ...v, cuotas: n, cada }
})
export type DatosPrestamo = z.output<typeof esquemaPrestamo>

export const esquemaCuota = z.object({ fecha, capital: centimos(true), interes: centimos(true) }).refine((v) => v.capital + v.interes > 0n, { path: ['capital'], message: t('errores.importe') })
export type DatosCuota = z.output<typeof esquemaCuota>
export const esquemaRevision = z.object({ tipoInteres: interes, desde: fecha })
export const MOVIMIENTOS = ['disponer', 'devolver', 'intereses'] as const
export const esquemaMovimiento = z.object({ que: z.enum(MOVIMIENTOS), fecha, importe: centimos(false) })
export type DatosMovimiento = z.output<typeof esquemaMovimiento>
export const esquemaNombre = z.object({ nombre })
