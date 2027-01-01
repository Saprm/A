import { z } from 'zod'
import { TIPOS_TRAMO } from '@/modulos/compras/tipos'
import { leerNumero } from '@/modulos/dinero/calculo'
import { fecha } from '@/modulos/ventas/esquema'
import { t } from '@/textos'

const numero = z.string().max(20).transform((v, ctx) => {
  const n = leerNumero(v.trim() || '0')
  if (!n || n.lt(0) || n.gt(100_000) || n.decimalPlaces() > 4) { ctx.addIssue({ code: 'custom', message: t('errores.numero') }); return z.NEVER }
  return n.toString()
})
const texto = (max: number) => z.string().trim().max(max, t('errores.largo', { max }))

export const esquemaDesplazamiento = z.object({
  empleadoId: z.uuid().nullable(), noDuplicado: z.boolean(), notas: texto(2000).transform((v) => v || null),
  tramos: z.array(z.object({ tipo: z.enum(TIPOS_TRAMO), fecha, lugar: texto(300), motivo: texto(300), cantidad: numero, precio: numero, noche: z.boolean(), extranjero: z.boolean() })
    .refine((x) => x.tipo === 'km' || Number.isInteger(Number(x.cantidad)), { path: ['cantidad'], message: t('errores.dias') })).max(100, t('errores.muchasLineas')),
})
export type EntradaDesplazamiento = z.input<typeof esquemaDesplazamiento>
export type DatosDesplazamiento = z.output<typeof esquemaDesplazamiento>
