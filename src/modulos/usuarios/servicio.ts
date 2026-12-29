import { randomInt, randomUUID } from 'node:crypto'
import { and, asc, eq } from 'drizzle-orm'
import { hashPassword } from 'better-auth/crypto'
import { bd, codigoError, conEmpresa, type Contexto, type Tx } from '@/db/conexion'
import { cuentasAcceso, miembros, sesiones, usuarios, type Rol } from '@/db/esquema'
import { nivel, SinPermiso } from '@/modulos/permisos/calculo'

export class YaExiste extends Error {}
export class UltimoAdministrador extends Error {}

export async function hayUsuarios() {
  return (await bd().select({ id: usuarios.id }).from(usuarios).limit(1)).length > 0
}

/** Sin letras ni cifras que se confundan al copiarla a mano. */
export function claveTemporal() {
  const letras = 'abcdefghjkmnpqrstuvwxyz23456789'
  const grupo = () => Array.from({ length: 4 }, () => letras[randomInt(letras.length)]).join('')
  return `${grupo()}-${grupo()}-${grupo()}-${grupo()}`
}

async function insertarUsuario(tx: Pick<Tx, 'insert'>, v: { nombre: string; email: string; clave: string; propietario: boolean; temporal: boolean }) {
  const id = randomUUID()
  await tx.insert(usuarios).values({ id, name: v.nombre, email: v.email, esPropietario: v.propietario, debeCambiarClave: v.temporal })
  await tx.insert(cuentasAcceso).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: await hashPassword(v.clave) })
  return id
}

/** Primera persona del programa. La base de datos impide que haya dos. */
export async function crearPropietario(v: { nombre: string; email: string; clave: string }) {
  if (await hayUsuarios()) throw new YaExiste()
  try {
    return await bd().transaction((tx) => insertarUsuario(tx, { ...v, propietario: true, temporal: false }))
  } catch (e) {
    if (codigoError(e) === '23505') throw new YaExiste()
    throw e
  }
}

async function exigirAdministrador(tx: Tx, c: Contexto) {
  const [m] = await tx.select({ rol: miembros.rol }).from(miembros)
    .where(and(eq(miembros.empresaId, c.empresaId), eq(miembros.usuarioId, c.usuarioId)))
  if (!m || nivel(m.rol, 'ajustes') !== 'todo') throw new SinPermiso()
}

export const listarMiembros = (c: Contexto) => conEmpresa(c, async (tx) => {
  await exigirAdministrador(tx, c)
  return tx.select({ id: usuarios.id, nombre: usuarios.name, email: usuarios.email, rol: miembros.rol, dosPasos: usuarios.twoFactorEnabled })
    .from(miembros).innerJoin(usuarios, eq(usuarios.id, miembros.usuarioId))
    .where(eq(miembros.empresaId, c.empresaId)).orderBy(asc(usuarios.name))
})

/**
 * Da acceso a una persona. Si es nueva en el programa devuelve su contraseña temporal,
 * que solo se ve una vez. Si ya entraba en otra empresa, conserva la suya.
 */
export const anadirMiembro = (c: Contexto, v: { nombre: string; email: string; rol: Rol }) => conEmpresa(c, async (tx) => {
  await exigirAdministrador(tx, c)
  const [previo] = await tx.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.email, v.email))
  const clave = previo ? null : claveTemporal()
  try {
    const usuarioId = previo?.id ?? await insertarUsuario(tx, { ...v, clave: clave!, propietario: false, temporal: true })
    await tx.insert(miembros).values({ empresaId: c.empresaId, usuarioId, rol: v.rol })
  } catch (e) {
    if (codigoError(e) === '23505') throw new YaExiste()
    throw e
  }
  return { clave }
})

async function comoAdministrador(c: Contexto, fn: (tx: Tx) => Promise<unknown>) {
  try {
    await conEmpresa(c, async (tx) => { await exigirAdministrador(tx, c); await fn(tx) })
  } catch (e) {
    if (codigoError(e) === 'CU001') throw new UltimoAdministrador()
    throw e
  }
}

const deEmpresa = (c: Contexto, usuarioId: string) => and(eq(miembros.empresaId, c.empresaId), eq(miembros.usuarioId, usuarioId))

export const cambiarRol = (c: Contexto, usuarioId: string, rol: Rol) => comoAdministrador(c, (tx) =>
  tx.update(miembros).set({ rol, actualizadoEn: new Date() }).where(deEmpresa(c, usuarioId)))

export const quitarMiembro = (c: Contexto, usuarioId: string) => comoAdministrador(c, (tx) =>
  tx.delete(miembros).where(deEmpresa(c, usuarioId)))

/** La persona ya ha puesto su propia contraseña. */
export const claveCambiada = (usuarioId: string) =>
  bd().update(usuarios).set({ debeCambiarClave: false, updatedAt: new Date() }).where(eq(usuarios.id, usuarioId))

/** Para `npm run usuario:clave`: contraseña temporal nueva y cierre de todas sus sesiones. */
export async function restablecerClave(email: string) {
  return bd().transaction(async (tx) => {
    const [u] = await tx.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.email, email.trim().toLowerCase()))
    if (!u) return null
    const clave = claveTemporal()
    await tx.update(cuentasAcceso).set({ password: await hashPassword(clave), updatedAt: new Date() })
      .where(and(eq(cuentasAcceso.userId, u.id), eq(cuentasAcceso.providerId, 'credential')))
    await tx.update(usuarios).set({ debeCambiarClave: true, updatedAt: new Date() }).where(eq(usuarios.id, u.id))
    await tx.delete(sesiones).where(eq(sesiones.userId, u.id))
    return clave
  })
}
