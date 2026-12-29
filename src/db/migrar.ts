import path from 'node:path'
import { drizzle } from 'drizzle-orm/node-postgres'
import { readMigrationFiles } from 'drizzle-orm/migrator'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import pg from 'pg'

const migrationsFolder = path.resolve('src/db/migraciones')

export async function conDueno<T>(url: string, fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({ connectionString: url })
  c.on('error', () => {})
  await c.connect()
  try {
    return await fn(c)
  } finally {
    await c.end().catch(() => {})
  }
}

/** Cambios de estructura ya aplicados y pendientes. */
export async function estadoMigraciones(url: string) {
  const total = readMigrationFiles({ migrationsFolder })
  return conDueno(url, async (c) => {
    const existe = (await c.query(`select to_regclass('drizzle.__drizzle_migrations') as t`)).rows[0].t
    const ultima = existe
      ? Number((await c.query('select max(created_at) as m from drizzle.__drizzle_migrations')).rows[0].m ?? 0)
      : 0
    const pendientes = total.filter((m) => m.folderMillis > ultima).length
    return { aplicadas: total.length - pendientes, pendientes }
  })
}

export async function aplicarMigraciones(url: string) {
  await conDueno(url, async (c) => {
    await c.query(`select pg_advisory_lock(hashtext('cuadra_migrar'))`)
    await migrate(drizzle(c), { migrationsFolder })
  })
}
