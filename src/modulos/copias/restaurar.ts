import fs from 'node:fs/promises'
import path from 'node:path'
import pg from 'pg'
import { archivoEntorno, entorno } from '@/config/entorno'
import { aplicarMigraciones, conDueno, estadoMigraciones } from '@/db/migrar'
import { normalizarClave } from './calculo'
import { desempaquetar } from './paquete'
import { contarFilas, ejecutarPg, hacerCopia, type Manifiesto } from './servicio'

/**
 * Restaura en una base de datos nueva, la comprueba y solo entonces la pone en lugar de la actual.
 * La anterior y sus archivos se conservan con otro nombre. Si algo falla antes del cambio, no se toca nada.
 */
export async function restaurar(origen: string, opciones: { clave?: string; decir?: (t: string) => void } = {}) {
  const decir = opciones.decir ?? (() => {})
  const clave = opciones.clave ? normalizarClave(opciones.clave) : entorno.claveCopias
  const actual = new URL(entorno.bdDueno)
  const nombre = decodeURIComponent(actual.pathname.slice(1))
  const marca = new Date().toISOString().replace(/\D/g, '').slice(0, 14)
  const nueva = `${nombre}_nueva_${marca}`
  const anterior = `${nombre}_anterior_${marca}`
  const urlDe = (bd: string) => Object.assign(new URL(actual), { pathname: `/${bd}` }).toString()
  const id = pg.escapeIdentifier
  const mantenimiento = <T>(fn: (c: pg.Client) => Promise<T>) => conDueno(urlDe('postgres'), fn)

  await fs.mkdir(entorno.datos, { recursive: true })
  const temporal = await fs.mkdtemp(path.join(entorno.datos, 'temporal-'))
  let cambiada = false
  try {
    decir('Comprobando la copia...')
    await desempaquetar(path.resolve(origen), temporal, clave)
    const manifiesto = JSON.parse(await fs.readFile(path.join(temporal, 'manifiesto.json'), 'utf8')) as Manifiesto

    if ((await estadoMigraciones(entorno.bdDueno)).aplicadas > 0) {
      decir('Guardando una copia de lo que hay ahora...')
      await hacerCopia('antes_de_restaurar')
    }

    decir('Restaurando en una base de datos aparte...')
    await mantenimiento((c) => c.query(`CREATE DATABASE ${id(nueva)} ENCODING 'UTF8' TEMPLATE template0`))
    await ejecutarPg('pg_restore', urlDe(nueva), ['--exit-on-error', '--no-password', '-d', nueva, path.join(temporal, 'base.dump')])
    await conDueno(urlDe(nueva), async (c) => {
      const filas = await contarFilas(c)
      const mal = Object.entries(manifiesto.tablas).filter(([t, n]) => filas[t] !== n)
      if (mal.length) throw new Error(`No coinciden las filas de: ${mal.map(([t]) => t).join(', ')}`)
      // La cola de tareas no se copia: se crea vacía y el programa la rellena al arrancar
      await c.query('CREATE SCHEMA IF NOT EXISTS pgboss AUTHORIZATION cuadra_app')
    })
    await aplicarMigraciones(urlDe(nueva))

    decir('Todo coincide. Cambiando a los datos restaurados...')
    await mantenimiento(async (c) => {
      await c.query(`ALTER DATABASE ${id(nombre)} WITH ALLOW_CONNECTIONS false`)
      try {
        // Solo las conexiones de programas: PostgreSQL aparta por sí mismo su limpieza automática, y a esa no se la puede cortar
        await c.query('select pg_terminate_backend(pid) from pg_stat_activity where datname = $1 and pid <> pg_backend_pid() and backend_type = $2', [nombre, 'client backend'])
        await c.query(`ALTER DATABASE ${id(nombre)} RENAME TO ${id(anterior)}`)
      } catch (e) {
        await c.query(`ALTER DATABASE ${id(nombre)} WITH ALLOW_CONNECTIONS true`)
        throw e
      }
      try {
        await c.query(`ALTER DATABASE ${id(nueva)} RENAME TO ${id(nombre)}`)
        cambiada = true
      } catch (e) {
        await c.query(`ALTER DATABASE ${id(anterior)} RENAME TO ${id(nombre)}`)
        throw e
      } finally {
        await c.query(`ALTER DATABASE ${id(cambiada ? anterior : nombre)} WITH ALLOW_CONNECTIONS true`)
      }
    })

    const archivos = path.join(entorno.datos, 'archivos')
    await fs.mkdir(path.join(temporal, 'archivos'), { recursive: true })
    await fs.rename(archivos, `${archivos}-anterior-${marca}`).catch((e) => { if (e.code !== 'ENOENT') throw e })
    await fs.rename(path.join(temporal, 'archivos'), archivos)

    let reiniciar = false
    if (manifiesto.secreto !== entorno.secreto) {
      const texto = await fs.readFile(archivoEntorno, 'utf8')
      await fs.writeFile(archivoEntorno, texto.replace(/^BETTER_AUTH_SECRET=.*$/m, () => `BETTER_AUTH_SECRET=${manifiesto.secreto}`), { mode: 0o600 })
      process.env.BETTER_AUTH_SECRET = manifiesto.secreto
      reiniciar = true
    }
    return { fecha: new Date(manifiesto.fecha), tablas: manifiesto.tablas, anterior, reiniciar }
  } finally {
    if (!cambiada) await mantenimiento((c) => c.query(`DROP DATABASE IF EXISTS ${id(nueva)}`)).catch(() => {})
    await fs.rm(temporal, { recursive: true, force: true })
  }
}
