import { z } from 'zod'
import { TIPOS_EMPRESA } from '@/db/esquema'
import { normalizarNif, revisarNif } from '@/modulos/nif/calculo'
import { t } from '@/textos'

const opcional = (max: number) => z.string().trim().max(max, t('errores.largo', { max })).transform((v) => v || null)

/** Provincias sin IVA: Las Palmas, Santa Cruz de Tenerife, Ceuta y Melilla. */
const SIN_IVA = ['35', '38', '51', '52']

export const esquemaEmpresa = z.object({
  tipo: z.enum(TIPOS_EMPRESA, t('errores.tipo')),
  razonSocial: z.string().trim().min(1, t('errores.razonSocial')).max(200, t('errores.largo', { max: 200 })),
  nombreComercial: opcional(200),
  nif: z.string().transform((v) => normalizarNif(v) || null),
  direccion: opcional(200),
  codigoPostal: z.string().trim().transform((v) => v || null)
    .refine((v) => !v || /^(0[1-9]|[1-4]\d|5[0-2])\d{3}$/.test(v), t('errores.codigoPostal'))
    .refine((v) => !v || !SIN_IVA.includes(v.slice(0, 2)), t('errores.territorio')),
  municipio: opcional(100),
  provincia: opcional(100),
  email: z.string().trim().transform((v) => v || null).refine((v) => !v || z.email().safeParse(v).success, t('errores.email')),
  telefono: opcional(30),
}).superRefine((v, ctx) => {
  if (!v.nif) return
  const r = revisarNif(v.nif, v.tipo)
  if (r !== 'correcto' && r !== 'dudoso') {
    const clave = r === 'forma_mal' && v.tipo === 'autonomo' ? 'forma_mal_persona' : r
    ctx.addIssue({ code: 'custom', path: ['nif'], message: t(`nif.${clave}`) })
  }
})

export type DatosEmpresa = z.output<typeof esquemaEmpresa>
