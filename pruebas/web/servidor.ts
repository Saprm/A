import { createHash } from 'node:crypto'
import { conDueno } from '../../src/db/migrar'

// Como en Render: base de datos ya creada y un administrador que no es superusuario
const raiz = process.env.PG_WEB_URL
if (!raiz) throw new Error('Esta prueba necesita PG_WEB_URL: un PostgreSQL aparte, porque cambia las claves de sus usuarios.')
await conDueno(raiz, async (c) => {
  if ((await c.query(`select 1 from pg_database where datname = 'cuadra'`)).rowCount) throw new Error('En este PostgreSQL está el programa de verdad. Usa otro.')
  await c.query('DROP DATABASE IF EXISTS cuadra_web_pruebas WITH (FORCE)')
  if (!(await c.query(`select 1 from pg_roles where rolname = 'cuadra_web_admin'`)).rowCount) await c.query(`CREATE ROLE cuadra_web_admin LOGIN CREATEROLE CREATEDB PASSWORD 'solo-pruebas'`)
  await c.query('CREATE DATABASE cuadra_web_pruebas OWNER cuadra_web_admin')
})
const admin = Object.assign(new URL(raiz), { username: 'cuadra_web_admin', password: 'solo-pruebas', pathname: '/cuadra_web_pruebas' }).toString()
Object.assign(process.env, {
  CUADRA_ENV: '.env.no-existe', CUADRA_DEMOSTRACION: '1', DATABASE_URL_ADMIN: admin, BETTER_AUTH_SECRET: 'secreto-solo-para-las-pruebas-web-0123456789',
  CUADRA_INVITACION_HUELLA: createHash('sha256').update('invitacion-de-prueba').digest('hex'), RENDER_EXTERNAL_URL: `http://localhost:${process.env.PORT}`,
})
await import('../../scripts/arrancar-web')
