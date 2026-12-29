import path from 'node:path'
import { archivoEntorno, entorno } from '@/config/entorno'
import { aplicarMigraciones } from '@/db/migrar'
import { preparar } from '@/db/preparar'

// La contraseña del administrador de PostgreSQL llega por variable de entorno y no se guarda.
const urlAdmin = process.env.PG_ADMIN_URL
if (!urlAdmin) throw new Error('Falta PG_ADMIN_URL, la dirección de PostgreSQL con su administrador.')
const datos = process.env.CUADRA_DATOS || process.env.DATOS_DIR
if (!datos) throw new Error('Falta CUADRA_DATOS, la carpeta para archivos y copias.')

const v = await preparar({
  urlAdmin, datos, archivo: archivoEntorno,
  baseDatos: process.env.CUADRA_BD || 'cuadra',
  puerto: Number(process.env.PUERTO) || 3000,
  pgBin: process.env.PG_BIN,
})
Object.assign(process.env, v)
await aplicarMigraciones(entorno.bdDueno)
console.log(`Base de datos preparada. Datos y copias en ${path.resolve(v.DATOS_DIR)}`)
