import { createHmac } from 'node:crypto'
import pg from 'pg'
import { conDueno } from './migrar'

/**
 * Para la versión de prueba en internet, donde la base de datos ya existe y no hay superusuario.
 * Crea los mismos dos usuarios que en el PC. Sus claves salen del secreto, así no hay que guardarlas.
 */
export async function prepararWeb(urlAdmin: string, secreto: string) {
  const clave = (rol: string) => createHmac('sha256', secreto).update(`postgres:${rol}`).digest('hex')
  const id = pg.escapeIdentifier
  await conDueno(urlAdmin, async (c) => {
    for (const rol of ['cuadra_app', 'cuadra_dueno']) {
      const hay = (await c.query('select 1 from pg_roles where rolname = $1', [rol])).rowCount
      await c.query(`${hay ? 'ALTER' : 'CREATE'} ROLE ${id(rol)} LOGIN PASSWORD ${pg.escapeLiteral(clave(rol))}`)
    }
    const { rows } = await c.query<{ bd: string; malos: string }>(`select current_database() as bd,
      (select count(*) from pg_roles where rolname in ('cuadra_app', 'cuadra_dueno') and (rolsuper or rolbypassrls)) as malos`)
    // Sin esto, la separación entre empresas no serviría de nada
    if (rows[0]!.malos !== '0') throw new Error('Los usuarios de la base de datos pueden saltarse la separación entre empresas.')
    await c.query('GRANT cuadra_app TO cuadra_dueno')
    await c.query(`GRANT CONNECT, CREATE ON DATABASE ${id(rows[0]!.bd)} TO cuadra_dueno`)
    await c.query(`GRANT CONNECT ON DATABASE ${id(rows[0]!.bd)} TO cuadra_app`)
    await c.query('GRANT USAGE, CREATE ON SCHEMA public TO cuadra_dueno')
  })
  const url = (rol: string) => Object.assign(new URL(urlAdmin), { username: rol, password: clave(rol) }).toString()
  return { DATABASE_URL: url('cuadra_app'), DATABASE_URL_DUENO: url('cuadra_dueno') }
}
