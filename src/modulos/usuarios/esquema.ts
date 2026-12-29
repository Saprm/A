import { z } from 'zod'
import { ROLES } from '@/db/esquema'
import { t } from '@/textos'

const nombre = z.string().trim().min(1, t('errores.nombre')).max(100, t('errores.largo', { max: 100 }))
const email = z.string().trim().toLowerCase().pipe(z.email(t('errores.email')))
export const clave = z.string().min(10, t('errores.clave')).max(128, t('errores.largo', { max: 128 }))

export const esquemaPropietario = z.object({ nombre, email, clave, repetir: z.string() })
  .refine((v) => v.clave === v.repetir, { path: ['repetir'], message: t('errores.repetir') })

export const esquemaMiembro = z.object({ nombre, email, rol: z.enum(ROLES, t('errores.rol')) })
export const esquemaRol = z.enum(ROLES, t('errores.rol'))
