import { z } from 'zod'
import { email } from '@/modulos/correo/esquema'
import { t } from '@/textos'
import { CLASES_ENVIO } from './tipos'

const lista = z.string().transform((v) => [...new Set(v.split(/[,;\s]+/).filter(Boolean))])
  .refine((v) => v.length > 0, t('errores.paraVacio')).refine((v) => v.length <= 10, t('errores.paraMuchos')).refine((v) => v.every((x) => email.safeParse(x).success), t('errores.para'))
const texto = z.string().trim().min(1, t('errores.mensaje')).max(5000, t('errores.largo', { max: 5000 }))

export const esquemaEmail = z.object({
  clase: z.enum(CLASES_ENVIO), para: lista, asunto: z.string().trim().min(1, t('errores.asunto')).max(200, t('errores.largo', { max: 200 })).refine((v) => !/[\r\n]/.test(v)), texto, copia: z.string().optional().transform((v) => v === 'on'),
})
export type DatosEmail = z.output<typeof esquemaEmail>
export const esquemaWhatsapp = z.object({ clase: z.enum(CLASES_ENVIO), para: z.string().regex(/^\d{8,15}$/), texto })
