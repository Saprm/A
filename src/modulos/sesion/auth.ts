import { drizzleAdapter } from '@better-auth/drizzle-adapter'
import { betterAuth } from 'better-auth'
import { nextCookies } from 'better-auth/next-js'
import { twoFactor } from 'better-auth/plugins'
import { entorno } from '@/config/entorno'
import { marca } from '@/config/marca'
import { bd } from '@/db/conexion'
import * as t from '@/db/esquema'

export const CLAVE_MINIMA = 10

function crear() {
  return betterAuth({
    appName: marca.nombre,
    baseURL: entorno.url,
    secret: entorno.secreto,
    database: drizzleAdapter(bd(), {
      provider: 'pg',
      schema: {
        user: t.usuarios, session: t.sesiones, account: t.cuentasAcceso,
        verification: t.verificaciones, twoFactor: t.dosPasos, rateLimit: t.limitesIntentos,
      },
    }),
    // Nadie se registra solo: la primera persona usa la pantalla inicial y al resto lo da de alta un administrador
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: CLAVE_MINIMA, maxPasswordLength: 128 },
    user: {
      additionalFields: {
        esPropietario: { type: 'boolean', input: false, defaultValue: false },
        debeCambiarClave: { type: 'boolean', input: false, defaultValue: false },
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
    rateLimit: {
      enabled: true, storage: 'database', window: 60, max: 200,
      customRules: { '/sign-in/email': { window: 60, max: 10 }, '/two-factor/*': { window: 60, max: 10 } },
    },
    // En el PC no hay intermediarios ni cabecera de IP que leer. En internet la pone Cloudflare, que va delante de Render
    advanced: { cookiePrefix: 'cuadra', ipAddress: entorno.demostracion ? { ipAddressHeaders: ['cf-connecting-ip', 'x-forwarded-for'] } : {} },
    telemetry: { enabled: false },
    plugins: [twoFactor({ issuer: marca.nombre }), nextCookies()],
  })
}

let guardada: ReturnType<typeof crear> | undefined
/** Se crea al usarse, para que compilar no necesite configuración. */
export const auth = () => (guardada ??= crear())
