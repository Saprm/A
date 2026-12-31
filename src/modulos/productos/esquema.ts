import { z } from 'zod'
import { leerNumero } from '@/modulos/dinero/calculo'
import { TIPOS_PRODUCTO } from '@/modulos/ventas/tipos'
import { t } from '@/textos'

const opcional = (max: number) => z.string().default('').transform((v) => v.trim() || null).refine((v) => !v || v.length <= max, t('errores.largo', { max }))

export const esquemaProducto = z.object({
  tipo: z.enum(TIPOS_PRODUCTO, t('errores.tipoProducto')),
  nombre: z.string().trim().min(1, t('errores.nombreProducto')).max(200, t('errores.largo', { max: 200 })),
  referencia: opcional(50),
  descripcion: opcional(1000),
  precio: z.string().transform((v, ctx) => {
    const n = leerNumero(v)
    if (!n || n.isNegative() || n.gte(1e9) || n.decimalPlaces() > 6) { ctx.addIssue({ code: 'custom', message: t('errores.precio') }); return z.NEVER }
    return n.toString()
  }),
  iva: z.string().min(1).max(20),
})
export type DatosProducto = z.output<typeof esquemaProducto>
