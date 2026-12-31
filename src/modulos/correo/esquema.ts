import { z } from 'zod'
import { t } from '@/textos'
import { GMAIL } from './tipos'

export const email = z.string().trim().max(200).refine((v) => z.email().safeParse(v).success, t('errores.email'))

export const esquemaCorreo = z.object({
  proveedor: z.enum(['gmail', 'otro']), direccion: email,
  nombre: z.string().trim().min(1, t('errores.nombre')).max(100, t('errores.largo', { max: 100 })).refine((v) => !/[\r\n<>"]/.test(v), t('errores.nombreCorreo')),
  /** Vacía, se queda la que hay. */
  claveCorreo: z.string().max(200).default(''),
  servidor: z.string().trim().toLowerCase().max(200).default(''), puerto: z.enum(['465', '587']).default('465'), usuario: z.string().trim().max(200).default(''),
}).transform((v) => ({
  direccion: v.direccion, nombre: v.nombre, usuario: v.proveedor === 'gmail' ? v.direccion : v.usuario || v.direccion, ...(v.proveedor === 'gmail' ? GMAIL : { servidor: v.servidor, puerto: Number(v.puerto) }),
  // Google enseña su contraseña de aplicación en grupos de cuatro letras, con espacios que no forman parte de ella
  clave: v.proveedor === 'gmail' ? v.claveCorreo.replace(/\s/g, '') : v.claveCorreo,
})).superRefine((v, ctx) => { if (!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(v.servidor)) ctx.addIssue({ code: 'custom', path: ['servidor'], message: t('errores.servidor') }) })
export type DatosCorreo = z.output<typeof esquemaCorreo>
