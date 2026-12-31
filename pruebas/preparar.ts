import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { aplicarMigraciones, conDueno } from '../src/db/migrar'
import { preparar } from '../src/db/preparar'

/** Base de datos y carpeta propias, creadas de cero. Nunca toca las del programa. */
export async function prepararPruebas(archivo: string, baseDatos: string, puerto = 3000) {
  const urlAdmin = process.env.PG_ADMIN_URL
  if (!urlAdmin) throw new Error('Las pruebas necesitan PG_ADMIN_URL.')
  const datos = path.join(os.tmpdir(), baseDatos)
  const limpiar = async () => {
    await conDueno(urlAdmin, async (c) => {
      const { rows } = await c.query('select datname from pg_database where datname like $1', [`${baseDatos.replace(/_/g, '\\_')}%`])
      for (const { datname } of rows) await c.query(`DROP DATABASE "${datname}" WITH (FORCE)`)
    })
    await fs.rm(datos, { recursive: true, force: true })
  }
  await limpiar()
  // Mismos usuarios de PostgreSQL que el programa: se reutilizan sus claves para no cambiárselas
  const real = await fs.readFile('.env', 'utf8').catch(() => '')
  await fs.writeFile(archivo, real.split('\n').filter((l) => l.startsWith('DATABASE_URL')).join('\n'))
  const v = await preparar({ urlAdmin, baseDatos, datos, archivo, puerto, pgBin: process.env.PG_BIN })
  await aplicarMigraciones(v.DATABASE_URL_DUENO)
  return { v, limpiar }
}

export default async function prepararIntegracion() {
  const parte = Number(process.env.PARTE)
  const { limpiar } = await prepararPruebas(parte ? `.env.pruebas-${parte}` : '.env.pruebas', parte ? `cuadra_parte${parte}` : 'cuadra_pruebas')
  return limpiar
}
