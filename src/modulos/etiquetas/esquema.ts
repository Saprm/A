import { z } from 'zod'
import { leerNumero } from '@/modulos/dinero/calculo'
import { t } from '@/textos'

const nombre = z.string().trim().min(1, t('errores.nombre')).max(60, t('errores.largo', { max: 60 }))

export const esquemaReparto = z.array(z.object({
  etiqueta: z.uuid(),
  pct: z.string().max(10).transform((v, ctx) => {
    const n = leerNumero(v)
    if (!n || n.lte(0) || n.gt(100) || n.decimalPlaces() > 2) { ctx.addIssue({ code: 'custom', message: t('errores.porcentaje') }); return z.NEVER }
    return n.toString()
  }),
})).max(50)
export const esquemaEtiqueta = z.object({ nombre })
/** Al crear un grupo se escriben de una vez sus etiquetas, separadas por comas. */
export const esquemaGrupo = z.object({ nombre, etiquetas: z.string().max(1000, t('errores.largo', { max: 1000 })).default('').transform((v) => [...new Set(v.split(/[,\n]/).map((x) => x.trim().slice(0, 60)).filter(Boolean))].slice(0, 50)) })
export type DatosGrupo = z.output<typeof esquemaGrupo>
