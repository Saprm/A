import { sql } from 'drizzle-orm'
import { conEmpresa, type Contexto, type Tx } from '@/db/conexion'
import type { Rol } from '@/db/esquema'
import { puedeTodo, puedeVer, SinPermiso, type Area } from './calculo'

/** Como conEmpresa, pero comprueba antes que el rol de la persona permite lo que va a hacer. */
export const conPermiso = <T>(c: Contexto, area: Area, para: 'ver' | 'cambiar', fn: (tx: Tx) => Promise<T>) => conEmpresa(c, async (tx) => {
  const { rows } = await tx.execute<{ rol: Rol | null }>(sql`select rol_en(empresa_actual()) as rol`)
  const rol = rows[0]?.rol
  if (!rol || !(para === 'ver' ? puedeVer : puedeTodo)(rol, area)) throw new SinPermiso()
  return fn(tx)
})

