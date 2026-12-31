import { z } from 'zod'
import { leerNumero } from '@/modulos/dinero/calculo'
import { esquemaProducto } from '@/modulos/productos/esquema'
import { t } from '@/textos'

export const esquemaTarifa = z.object({
  nombre: z.string().trim().min(1, t('errores.nombre')).max(60, t('errores.largo', { max: 60 })),
  descuento: z.string().default('').transform((v, ctx) => {
    const n = leerNumero(v || '0')
    if (!n || n.isNegative() || n.gt(100) || n.decimalPlaces() > 2) { ctx.addIssue({ code: 'custom', message: t('errores.porcentaje') }); return z.NEVER }
    return n.toString()
  }),
})
export const esquemaPrecio = z.object({ productoId: z.uuid(t('tarifas.eligeProducto')), precio: esquemaProducto.shape.precio })
