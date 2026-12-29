import { execFile } from 'node:child_process'
import { createReadStream } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import { desc, eq } from 'drizzle-orm'
import { entorno } from '@/config/entorno'
import { bd } from '@/db/conexion'
import { ajustesPrograma, copias, type TipoCopia } from '@/db/esquema'
import { conDueno } from '@/db/migrar'
import { copiasSobrantes, leerNombre, nombreCopia, tocaCopia } from './calculo'
import { empaquetar, verificar, type Entrada } from './paquete'

const ejecutar = promisify(execFile)

export const herramientaPg = (nombre: string) => (entorno.pgBin ? path.join(entorno.pgBin, nombre) : nombre)
export const carpetaCopias = () => path.join(entorno.datos, 'copias')

export type Manifiesto = {
  version: 1
  fecha: string
  tipo: TipoCopia
  /** Filas de cada tabla, para comprobar la restauración. */
  tablas: Record<string, number>
  /** Hace falta para que la verificación en dos pasos siga funcionando en otro ordenador. */
  secreto: string
}

export async function ejecutarPg(programa: string, url: string, args: string[]) {
  const u = new URL(url)
  try {
    await ejecutar(herramientaPg(programa), args, {
      // La contraseña va por entorno, no en la orden, donde otros programas podrían verla
      env: { ...process.env, PGHOST: u.hostname, PGPORT: u.port || '5432', PGUSER: u.username, PGPASSWORD: u.password, PGDATABASE: u.pathname.slice(1) },
      maxBuffer: 16 * 1024 * 1024,
      windowsHide: true,
    })
  } catch (e) {
    const x = e as { code?: string; stderr?: string; message: string }
    if (x.code === 'ENOENT') throw new Error(`No se encuentra ${programa}. Revisa PG_BIN en la configuración.`)
    throw new Error(x.stderr?.trim() || x.message)
  }
}

export async function contarFilas(c: { query: (q: string) => Promise<{ rows: Record<string, string>[] }> }) {
  const { rows } = await c.query(`select tablename from pg_tables where schemaname = 'public' order by 1`)
  const tablas: Record<string, number> = {}
  for (const { tablename } of rows) {
    tablas[tablename!] = Number((await c.query(`select count(*) as n from public."${tablename}"`)).rows[0]!.n)
  }
  return tablas
}

async function archivosDe(raiz: string, prefijo: string): Promise<Entrada[]> {
  const todo = await fs.readdir(raiz, { recursive: true, withFileTypes: true }).catch(() => [])
  return todo.filter((f) => f.isFile()).map((f) => {
    const ruta = path.join(f.parentPath, f.name)
    return { nombre: `${prefijo}/${path.relative(raiz, ruta).split(path.sep).join('/')}`, ruta }
  })
}

export async function segundaUbicacion(): Promise<string | null> {
  const [f] = await bd().select().from(ajustesPrograma).where(eq(ajustesPrograma.clave, 'copias_segunda_ubicacion'))
  return f?.valor || null
}

export class ErrorCarpeta extends Error {}

export async function guardarSegundaUbicacion(ruta: string) {
  const valor = ruta.trim()
  if (valor) {
    if (!path.isAbsolute(valor)) throw new ErrorCarpeta('absoluta')
    const real = path.resolve(valor)
    if (real === path.resolve(carpetaCopias())) throw new ErrorCarpeta('misma')
    const prueba = path.join(real, `.cuadra-prueba-${process.pid}`)
    try {
      await fs.writeFile(prueba, 'ok')
      await fs.rm(prueba)
    } catch {
      throw new ErrorCarpeta('sin_acceso')
    }
  }
  await guardarAjuste('copias_segunda_ubicacion', valor)
}

async function guardarAjuste(clave: string, valor: string) {
  await bd().insert(ajustesPrograma).values({ clave, valor })
    .onConflictDoUpdate({ target: ajustesPrograma.clave, set: { valor, actualizadoEn: new Date() } })
}

export const confirmarClaveGuardada = () => guardarAjuste('copias_clave_guardada', 'si')

async function limpiar(carpeta: string) {
  const enDisco = (await fs.readdir(carpeta)).map(leerNombre).filter((c) => c !== null)
  for (const c of copiasSobrantes(enDisco)) await fs.rm(path.join(carpeta, c.archivo))
}

async function anotar(v: typeof copias.$inferInsert) {
  await conDueno(entorno.bdDueno, (c) => c.query(
    `insert into copias (tipo, archivo, bytes, correcta, error, segunda_ubicacion) values ($1,$2,$3,$4,$5,$6)`,
    [v.tipo, v.archivo ?? null, v.bytes ?? null, v.correcta, v.error ?? null, v.segundaUbicacion],
  ))
}

/** Copia cifrada de la base de datos y los archivos, comprobada antes de darla por buena. */
export async function hacerCopia(tipo: TipoCopia, opciones: { anotarEnBd?: boolean } = {}): Promise<{ archivo: string; ruta: string; bytes: number; segunda: 'correcta' | 'error' | 'sin_configurar' }> {
  const anotarEnBd = opciones.anotarEnBd ?? true
  const destino = carpetaCopias()
  await fs.mkdir(destino, { recursive: true })
  const temporal = await fs.mkdtemp(path.join(entorno.datos, 'temporal-'))
  const parcial = path.join(temporal, 'copia.parcial')
  try {
    const volcado = path.join(temporal, 'base.dump')
    const manifiesto = await conDueno(entorno.bdDueno, async (c): Promise<Manifiesto> => {
      await c.query(`select pg_advisory_lock(hashtext('cuadra_copia'))`)
      // La copia y el recuento de filas salen de la misma «foto» de los datos
      await c.query('begin isolation level repeatable read read only')
      const foto = (await c.query('select pg_export_snapshot() as s')).rows[0].s as string
      const tablas = await contarFilas(c)
      await ejecutarPg('pg_dump', entorno.bdDueno, ['-Fc', `--snapshot=${foto}`, '--exclude-schema=pgboss', '-f', volcado])
      await c.query('commit')
      return { version: 1, fecha: new Date().toISOString(), tipo, tablas, secreto: entorno.secreto }
    })
    const rutaManifiesto = path.join(temporal, 'manifiesto.json')
    await fs.writeFile(rutaManifiesto, JSON.stringify(manifiesto))
    await empaquetar([
      { nombre: 'manifiesto.json', ruta: rutaManifiesto },
      { nombre: 'base.dump', ruta: volcado },
      ...(await archivosDe(path.join(entorno.datos, 'archivos'), 'archivos')),
    ], parcial, entorno.claveCopias)
    await verificar(parcial, entorno.claveCopias)

    const archivo = nombreCopia(new Date(), tipo)
    const ruta = path.join(destino, archivo)
    await fs.rename(parcial, ruta)
    const { size: bytes } = await fs.stat(ruta)

    let segunda: 'correcta' | 'error' | 'sin_configurar' = 'sin_configurar'
    let error: string | undefined
    const otra = anotarEnBd ? await segundaUbicacion() : null
    if (otra) {
      try {
        // Con otro nombre hasta que esté entera, por si se desconecta el disco a medias
        const p = path.join(otra, `${archivo}.parcial`)
        await fs.copyFile(ruta, p)
        await verificar(p, entorno.claveCopias)
        await fs.rename(p, path.join(otra, archivo))
        await limpiar(otra)
        segunda = 'correcta'
      } catch (e) {
        segunda = 'error'
        error = (e as Error).message
      }
    }
    await limpiar(destino)
    if (anotarEnBd) await anotar({ tipo, archivo, bytes, correcta: true, error, segundaUbicacion: segunda })
    return { archivo, ruta, bytes, segunda }
  } catch (e) {
    if (anotarEnBd) await anotar({ tipo, correcta: false, error: (e as Error).message, segundaUbicacion: 'sin_configurar' }).catch(() => {})
    throw e
  } finally {
    await fs.rm(temporal, { recursive: true, force: true })
  }
}

/** La llama la tarea programada: hace la copia del día si aún falta. */
export async function copiaDelDia(ahora = new Date()) {
  const [ultima] = await bd().select().from(copias).where(eq(copias.tipo, 'automatica')).orderBy(desc(copias.id)).limit(1)
  // Si la última falló se reintenta en la siguiente revisión
  if (ultima?.correcta && !tocaCopia(ultima.fecha, ahora)) return null
  return hacerCopia('automatica')
}

export type FilaCopia = { clave: string; fecha: Date; tipo: TipoCopia; archivo: string | null; bytes: number | null; correcta: boolean; segunda: 'correcta' | 'error' | 'sin_configurar' | null }

/** Las copias que hay de verdad en el disco, más los últimos intentos fallidos. */
export async function listarCopias(): Promise<FilaCopia[]> {
  const anotadas = await bd().select().from(copias).orderBy(desc(copias.id)).limit(300)
  const nombres = await fs.readdir(carpetaCopias()).catch(() => [] as string[])
  const enDisco = await Promise.all(nombres.map(leerNombre).filter((c) => c !== null).map(async (c): Promise<FilaCopia> => ({
    clave: c.archivo, fecha: c.fecha, tipo: c.tipo, archivo: c.archivo, correcta: true,
    bytes: (await fs.stat(path.join(carpetaCopias(), c.archivo))).size,
    segunda: anotadas.find((a) => a.archivo === c.archivo)?.segundaUbicacion ?? null,
  })))
  const fallidas = anotadas.filter((a) => !a.correcta).slice(0, 5).map((a): FilaCopia => ({
    clave: `error-${a.id}`, fecha: a.fecha, tipo: a.tipo, archivo: null, bytes: null, correcta: false, segunda: null,
  }))
  return [...enDisco, ...fallidas].sort((a, b) => b.fecha.getTime() - a.fecha.getTime())
}

export type AvisoCopias = 'sin_copias' | 'ultima_fallida' | 'atrasada' | 'sin_segunda' | 'segunda_fallida' | 'clave_sin_guardar'

export async function avisosCopias(ahora = new Date()): Promise<AvisoCopias[]> {
  const [ultima] = await bd().select().from(copias).orderBy(desc(copias.id)).limit(1)
  const [buena] = await bd().select().from(copias).where(eq(copias.correcta, true)).orderBy(desc(copias.id)).limit(1)
  const ajustes = await bd().select().from(ajustesPrograma)
  const tiene = (k: string) => ajustes.some((a) => a.clave === k && a.valor)
  const avisos: AvisoCopias[] = []
  if (!buena) avisos.push('sin_copias')
  else if (ahora.getTime() - buena.fecha.getTime() > 48 * 3600_000) avisos.push('atrasada')
  if (ultima && !ultima.correcta) avisos.push('ultima_fallida')
  if (!tiene('copias_segunda_ubicacion')) avisos.push('sin_segunda')
  else if (buena?.segundaUbicacion === 'error') avisos.push('segunda_fallida')
  if (!tiene('copias_clave_guardada')) avisos.push('clave_sin_guardar')
  return avisos
}

/** Para descargarla. Solo admite nombres de copia, nunca rutas. */
export async function abrirCopia(archivo: string) {
  if (!leerNombre(archivo)) return null
  const ruta = path.join(carpetaCopias(), archivo)
  const info = await fs.stat(ruta).catch(() => null)
  return info && { flujo: createReadStream(ruta), bytes: info.size }
}
