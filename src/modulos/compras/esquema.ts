import { z } from 'zod'
import { leerNumero } from '@/modulos/dinero/calculo'
import { esquemaCobro, fecha } from '@/modulos/ventas/esquema'
import { t } from '@/textos'
import { CLASES_PAPEL, MEDIOS_PAGO, REGIMENES, TIPOS_EMPLEADO } from './tipos'

/** Importe en euros, con signo: un abono de un proveedor resta. Vacío es cero. */
export const centimos = z.string().max(40).transform((v, ctx) => {
  const n = leerNumero(v.trim() || '0')
  if (!n || n.decimalPlaces() > 2 || n.abs().gt(1e10)) { ctx.addIssue({ code: 'custom', message: t('errores.importeGasto') }); return z.NEVER }
  return BigInt(n.times(100).toFixed(0))
})
const pct = z.string().max(10).transform((v, ctx) => {
  const n = leerNumero(v.trim() || '0')
  if (!n || n.lt(0) || n.gt(100) || n.decimalPlaces() > 2) { ctx.addIssue({ code: 'custom', message: t('errores.porcentaje') }); return z.NEVER }
  return n.toString()
})
export const etiquetas = z.string().max(300, t('errores.largo', { max: 300 })).transform((v) => [...new Set(v.split(',').map((x) => x.trim()).filter(Boolean))].slice(0, 20))
const largo = (max: number) => z.string().trim().max(max, t('errores.largo', { max })).transform((v) => v || null)

/** Un borrador se guarda aunque esté a medias: lo que falte se exige al confirmar. */
export const esquemaGasto = z.object({
  clase: z.enum(CLASES_PAPEL), contactoId: z.uuid().nullable(), numero: largo(60), fecha, vence: fecha.nullable(),
  regimen: z.enum(REGIMENES), /** El tique lleva el NIF y los datos de la empresa. */ conDatos: z.boolean(),
  retencion: z.string().max(20).nullable(), cuotaRetencion: centimos, /** Lo que pone el papel, para compararlo con la suma. */ total: centimos,
  pagadoMedio: z.enum(MEDIOS_PAGO).nullable(), /** Quién lo ha pagado de su bolsillo. */ empleadoId: z.uuid().nullable(), /** Con qué tarjeta. */ tarjetaId: z.uuid().nullable().default(null), pagadoFecha: fecha.nullable(), noDuplicado: z.boolean(), notas: largo(2000),
  lineas: z.array(z.object({ concepto: z.string().trim().max(500, t('errores.largo', { max: 500 })), cuenta: z.string().regex(/^\d{0,12}$/), base: centimos, iva: z.string().max(20), cuota: centimos, deduciblePct: pct, etiquetas })).max(100, t('errores.muchasLineas')),
})
export type EntradaGasto = z.input<typeof esquemaGasto>
export type DatosGasto = z.output<typeof esquemaGasto>

/** Dónde sale el dinero de un pago. Una tarjeta se elige como «tarjeta:» y su identificador. */
export const esquemaPago = esquemaCobro.extend({
  medio: z.string().max(60).transform((v, ctx): { medio: 'banco' | 'caja' | 'tarjeta'; tarjetaId: string | null } => {
    if (v === 'banco' || v === 'caja') return { medio: v, tarjetaId: null }
    const id = z.uuid().safeParse(v.replace(/^tarjeta:/, ''))
    if (v.startsWith('tarjeta:') && id.success) return { medio: 'tarjeta', tarjetaId: id.data }
    ctx.addIssue({ code: 'custom', message: t('errores.medio') }); return z.NEVER
  }),
}).transform(({ medio, ...x }) => ({ ...x, ...medio }))

export const esquemaTarjeta = z.object({ nombre: z.string().trim().min(1, t('errores.nombre')).max(100, t('errores.largo', { max: 100 })) })

export const esquemaEmpleado = z.object({ nombre: z.string().trim().min(1, t('errores.nombre')).max(200, t('errores.largo', { max: 200 })), tipo: z.enum(TIPOS_EMPLEADO, t('errores.tipoContacto')) })
export type DatosEmpleado = z.output<typeof esquemaEmpleado>
