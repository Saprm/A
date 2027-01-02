import { z } from 'zod'
import { D, leerNumero } from '@/modulos/dinero/calculo'
import { esFecha } from '@/modulos/dinero/fechas'
import { esquemaReparto } from '@/modulos/etiquetas/esquema'
import { t } from '@/textos'
import { FORMAS_PAGO, MEDIOS_COBRO, MOTIVOS, MOTIVOS_DESCUENTO, TIPOS_DESCUENTO, TIPOS_LINEA } from './tipos'

const cifra = (error: string, min: number, max: number, decimales: number) => z.string().max(40).transform((v, ctx) => {
  const n = leerNumero(v || '0')
  if (!n || n.lt(min) || n.gt(max) || n.decimalPlaces() > decimales) { ctx.addIssue({ code: 'custom', message: error }); return z.NEVER }
  return n.toString()
})
export const fecha = z.string().refine(esFecha, t('errores.fecha'))
const tipoDescuento = z.enum(TIPOS_DESCUENTO).nullish()
const uuid = z.uuid().nullable()

/** Un borrador se guarda aunque esté a medias: lo que falte se exige al emitir. */
export const esquemaBorrador = z.object({
  /** Solo al crearlo. Las rectificativas nacen de la factura que corrigen. */
  clase: z.enum(['factura', 'simplificada']).default('factura'),
  contactoId: uuid, serieId: z.uuid(), fecha, fechaOperacion: fecha.nullable(),
  descuento: cifra(t('errores.porcentaje'), 0, 100, 2), tipoDescuento, preciosConIva: z.boolean(), retencion: z.string().max(20).nullable(), formaPago: z.enum(FORMAS_PAGO),
  plazos: z.array(z.object({ dias: z.number().int(t('errores.dias')).min(0, t('errores.dias')).max(730, t('errores.dias')), pct: cifra(t('errores.porcentaje'), 0.01, 100, 2) })).min(1).max(12)
    .refine((p) => p.reduce((s, x) => s.plus(x.pct ?? 0), new D(0)).eq(100), t('errores.plazos')),
  notas: z.string().trim().max(2000, t('errores.largo', { max: 2000 })).transform((v) => v || null),
  lineas: z.array(z.object({
    productoId: uuid, tipo: z.enum(TIPOS_LINEA), concepto: z.string().trim().max(1000, t('errores.largo', { max: 1000 })),
    cantidad: cifra(t('errores.cantidad'), -1e7, 1e7, 6), precio: cifra(t('errores.precioLinea'), -1e8, 1e8, 6), descuento: cifra(t('errores.porcentaje'), 0, 100, 2), tipoDescuento, iva: z.string().max(20),
    /** Línea del presupuesto, pedido o albarán de la que sale. */ origenId: uuid.optional(),
    reparto: esquemaReparto.optional(),
  })).max(300, t('errores.muchasLineas')),
})
export type EntradaBorrador = z.input<typeof esquemaBorrador>
export type DatosBorrador = z.output<typeof esquemaBorrador>

export const esquemaRectificar = z.object({
  motivo: z.enum(MOTIVOS),
  porcentaje: z.string().default('').transform((v) => v.trim()),
}).transform((v, ctx) => {
  if (!MOTIVOS_DESCUENTO.includes(v.motivo)) return { motivo: v.motivo, porcentaje: null }
  const n = leerNumero(v.porcentaje)
  if (!n || n.lte(0) || n.gt(100) || n.decimalPlaces() > 2) { ctx.addIssue({ code: 'custom', path: ['porcentaje'], message: t('errores.porcentajeDescuento') }); return z.NEVER }
  return { motivo: v.motivo, porcentaje: n.toString() }
})

export const esquemaCobro = z.object({
  fecha, medio: z.enum(MEDIOS_COBRO),
  importe: z.string().transform((v, ctx) => {
    const n = leerNumero(v)
    if (!n || !n.isPositive() || n.isZero() || n.decimalPlaces() > 2 || n.gt(1e12)) { ctx.addIssue({ code: 'custom', message: t('errores.importe') }); return z.NEVER }
    return BigInt(n.times(100).toFixed(0))
  }),
})
