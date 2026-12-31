import { z } from 'zod'
import { leerNumero } from '@/modulos/dinero/calculo'
import { esFecha } from '@/modulos/dinero/fechas'
import { esquemaBorrador, fecha } from '@/modulos/ventas/esquema'
import { t } from '@/textos'
import { CLASES_PREVIO, PERIODOS } from './tipos'

export const esquemaPrevio = esquemaBorrador.omit({ clase: true, fechaOperacion: true }).extend({ clase: z.enum(CLASES_PREVIO), fechaLimite: fecha.nullable(),
  /** Solo en contratos. */
  cadaMeses: z.number().refine((n) => (PERIODOS as readonly number[]).includes(n)).nullable().default(null), avisoDias: z.number().int(t('errores.dias')).min(0, t('errores.dias')).max(365, t('errores.dias')).default(30),
  /** Solo en pedidos y albaranes: otra dirección del cliente. */
  direccionId: z.uuid().nullable().default(null),
})
export type EntradaPrevio = z.input<typeof esquemaPrevio>
export type DatosPrevio = z.output<typeof esquemaPrevio>

export const esquemaRenovar = z.object({
  fin: z.string().transform((v) => v || null).refine((v) => !v || esFecha(v), t('errores.fecha')),
  subida: z.string().default('').transform((v, ctx) => {
    const n = leerNumero(v || '0')
    if (!n || n.lt(-50) || n.gt(100) || n.decimalPlaces() > 2) { ctx.addIssue({ code: 'custom', message: t('errores.subida') }); return z.NEVER }
    return n.toString()
  }),
})
