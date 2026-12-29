import { randomBytes } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import pg from 'pg'
import { conDueno } from './migrar'

export type OpcionesPreparar = { urlAdmin: string; baseDatos: string; datos: string; archivo: string; puerto?: number; pgBin?: string }

const clave = () => randomBytes(24).toString('hex')

/**
 * Crea los dos usuarios de PostgreSQL y la base de datos, y escribe el archivo de configuración.
 * Se puede repetir: conserva las claves que ya hubiera, sobre todo la de las copias.
 */
export async function preparar(o: OpcionesPreparar) {
  const previo = await fs.readFile(o.archivo, 'utf8').catch(() => '')
  const de = (n: string) => previo.match(new RegExp(`^${n}=(.*)$`, 'm'))?.[1]?.trim() || ''
  const claveDe = (url: string) => (url ? new URL(url).password : '')
  const app = claveDe(de('DATABASE_URL')) || clave()
  const dueno = claveDe(de('DATABASE_URL_DUENO')) || clave()
  const id = pg.escapeIdentifier

  await conDueno(o.urlAdmin, async (c) => {
    for (const [rol, pw, extra] of [['cuadra_app', app, 'NOCREATEDB'], ['cuadra_dueno', dueno, 'CREATEDB']] as const) {
      const hay = (await c.query('select 1 from pg_roles where rolname = $1', [rol])).rowCount
      await c.query(`${hay ? 'ALTER' : 'CREATE'} ROLE ${id(rol)} LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE ${extra} PASSWORD ${pg.escapeLiteral(pw)}`)
    }
    // El dueño puede cortar las conexiones del programa al restaurar una copia
    await c.query('GRANT cuadra_app TO cuadra_dueno')
    const hay = (await c.query('select 1 from pg_database where datname = $1', [o.baseDatos])).rowCount
    if (!hay) await c.query(`CREATE DATABASE ${id(o.baseDatos)} OWNER cuadra_dueno ENCODING 'UTF8' TEMPLATE template0`)
  })

  const admin = new URL(o.urlAdmin)
  const url = (rol: string, pw: string) => `postgres://${rol}:${pw}@${admin.hostname}:${admin.port || 5432}/${o.baseDatos}`
  const puerto = o.puerto ?? 3000
  const valores = {
    DATABASE_URL: url('cuadra_app', app),
    DATABASE_URL_DUENO: url('cuadra_dueno', dueno),
    BETTER_AUTH_SECRET: de('BETTER_AUTH_SECRET') || clave(),
    APP_URL: de('APP_URL') || `http://localhost:${puerto}`,
    PUERTO: de('PUERTO') || String(puerto),
    DATOS_DIR: de('DATOS_DIR') || path.resolve(o.datos),
    COPIAS_CLAVE: de('COPIAS_CLAVE') || randomBytes(32).toString('hex'),
    PG_BIN: o.pgBin ?? de('PG_BIN'),
  }
  await fs.writeFile(o.archivo, Object.entries(valores).map(([k, v]) => `${k}=${v}`).join('\n') + '\n', { mode: 0o600 })
  await fs.mkdir(path.join(valores.DATOS_DIR, 'archivos'), { recursive: true })
  return valores
}
