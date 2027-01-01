import { z } from 'zod'
import { CADENCIAS } from '@/modulos/compras/tipos'
import { fecha } from '@/modulos/ventas/esquema'

export const esquemaRecurrente = z.object({
  cadaMeses: z.string().transform(Number).pipe(z.literal([...CADENCIAS])), proxima: fecha,
  hasta: z.string().transform((v) => v || null).pipe(fecha.nullable()),
})
export type DatosRecurrente = z.output<typeof esquemaRecurrente>
