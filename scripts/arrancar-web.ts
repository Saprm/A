import { createRequire } from 'node:module'
import { aplicarMigraciones } from '@/db/migrar'
import { prepararWeb } from '@/db/preparar-web'

// Arranque de la versión de prueba en internet (render.yaml). Solo con datos inventados: no hace copias.
const { DATABASE_URL_ADMIN: admin, BETTER_AUTH_SECRET: secreto, PORT = '10000', RENDER_EXTERNAL_URL } = process.env
if (process.env.CUADRA_DEMOSTRACION !== '1' || !admin || !secreto) throw new Error('Faltan CUADRA_DEMOSTRACION, DATABASE_URL_ADMIN o BETTER_AUTH_SECRET.')
delete process.env.DATABASE_URL_ADMIN
const urls = await prepararWeb(admin, secreto)
await aplicarMigraciones(urls.DATABASE_URL_DUENO)
// El programa en marcha solo conoce al usuario sin privilegios
Object.assign(process.env, { NODE_ENV: 'production', DATABASE_URL: urls.DATABASE_URL, APP_URL: process.env.APP_URL || RENDER_EXTERNAL_URL })
const next = createRequire(import.meta.url).resolve('next/dist/bin/next')
process.argv = [process.execPath, next, 'start', '-H', '0.0.0.0', '-p', PORT]
await import(`file://${next}`)
