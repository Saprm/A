import { sql } from 'drizzle-orm'
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import { entorno } from '@/config/entorno'
import * as esquema from './esquema'

type Bd = NodePgDatabase<typeof esquema>
export type Tx = Parameters<Parameters<Bd['transaction']>[0]>[0]

// En desarrollo Next recarga los módulos: se guarda aquí para no abrir conexiones sin fin.
const global_ = globalThis as unknown as { cuadraPool?: pg.Pool; cuadraBd?: Bd }

function pool(): pg.Pool {
  if (!global_.cuadraPool) {
    // Sin JIT: compilar cada consulta tarda más que ejecutarla, porque aquí son cortas
    global_.cuadraPool = new pg.Pool({ connectionString: entorno.bd, max: 10, connectionTimeoutMillis: 5000, options: '-c jit=off' })
    // Al restaurar una copia se cortan las conexiones: sin esto, el programa se cerraría.
    global_.cuadraPool.on('error', (e) => console.error('Conexión con la base de datos perdida:', e.message))
  }
  return global_.cuadraPool
}

/**
 * Conexión sin empresa. Solo para acceso (Better Auth) y ajustes del programa.
 * Para datos de negocio usa conUsuario o conEmpresa: sin ellas, PostgreSQL no devuelve ninguna fila.
 */
export function bd(): Bd {
  return (global_.cuadraBd ??= drizzle(pool(), { schema: esquema }))
}

export async function cerrarBd() {
  await global_.cuadraPool?.end()
  global_.cuadraPool = undefined
  global_.cuadraBd = undefined
}

export type ContextoUsuario = { usuarioId: string; origen: esquema.Origen }
export type Contexto = ContextoUsuario & { empresaId: string }

async function transaccion<T>(c: ContextoUsuario, empresaId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return bd().transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.usuario_id', ${c.usuarioId}, true),
      set_config('app.empresa_id', ${empresaId}, true), set_config('app.origen', ${c.origen}, true)`)
    return fn(tx)
  })
}

/** Todo lo que hace `fn` ocurre dentro de una empresa, y se guarda entero o no se guarda. */
export const conEmpresa = <T>(c: Contexto, fn: (tx: Tx) => Promise<T>) => transaccion(c, c.empresaId, fn)

/** Para lo que es de la persona y no de una empresa concreta, como la lista de sus empresas. */
export const conUsuario = <T>(c: ContextoUsuario, fn: (tx: Tx) => Promise<T>) => transaccion(c, '', fn)

/** Código de error de PostgreSQL, esté o no envuelto por Drizzle. */
export function codigoError(e: unknown): string | undefined {
  for (let x = e as { code?: unknown; cause?: unknown } | undefined; x; x = x.cause as typeof x) {
    if (typeof x.code === 'string') return x.code
  }
}
