import { z } from 'zod'
import { ibanCorrecto, normalizarIban } from '@/modulos/iban'
import { normalizarNif, revisarNifContacto } from '@/modulos/nif/calculo'
import { FORMAS_PAGO, TIPOS_CONTACTO } from '@/modulos/ventas/tipos'
import { t } from '@/textos'

const opcional = (max: number) => z.string().default('').transform((v) => v.trim() || null).refine((v) => !v || v.length <= max, t('errores.largo', { max }))
const marcado = z.string().optional().transform((v) => v === 'on')

export const esquemaContacto = z.object({
  esCliente: marcado, esProveedor: marcado,
  tipo: z.enum(TIPOS_CONTACTO, t('errores.tipoContacto')),
  razonSocial: z.string().trim().min(1, t('errores.nombreContacto')).max(200, t('errores.largo', { max: 200 })),
  nombreComercial: opcional(200),
  nif: z.string().default('').transform((v) => normalizarNif(v) || null),
  direccion: opcional(200),
  codigoPostal: opcional(5).refine((v) => !v || /^(0[1-9]|[1-4]\d|5[0-2])\d{3}$/.test(v), t('errores.codigoPostal')),
  municipio: opcional(100), provincia: opcional(100),
  email: opcional(200).refine((v) => !v || z.email().safeParse(v).success, t('errores.email')),
  telefono: opcional(30),
  formaPago: z.enum(FORMAS_PAGO).default('transferencia'),
  diasVencimiento: z.string().default('0').transform((v) => Number(v.trim() || 0)).refine((v) => Number.isInteger(v) && v >= 0 && v <= 365, t('errores.dias')),
  iban: z.string().default('').transform((v) => normalizarIban(v) || null).refine((v) => !v || ibanCorrecto(v), t('errores.iban')),
  retencion: opcional(20),
  etiquetas: z.string().default('').transform((v) => [...new Set(v.split(',').map((x) => x.trim()).filter(Boolean))].slice(0, 20)),
  notas: opcional(2000),
}).superRefine((v, ctx) => {
  if (!v.esCliente && !v.esProveedor) ctx.addIssue({ code: 'custom', path: ['esCliente'], message: t('errores.usoContacto') })
  if (!v.nif) return
  const r = revisarNifContacto(v.nif, v.tipo)
  if (r === 'forma_mal') ctx.addIssue({ code: 'custom', path: ['nif'], message: t(v.tipo === 'empresa' ? 'nif.forma_mal_entidad' : 'nif.forma_mal_persona') })
  if (r === 'letra_mal') ctx.addIssue({ code: 'custom', path: ['nif'], message: t('nif.letra_mal') })
})
export type DatosContacto = z.output<typeof esquemaContacto>
