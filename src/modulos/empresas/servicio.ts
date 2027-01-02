import { randomUUID } from 'node:crypto'
import { and, asc, eq, isNotNull, isNull } from 'drizzle-orm'
import { conEmpresa, conUsuario, type Contexto, type ContextoUsuario } from '@/db/conexion'
import { empresas, miembros, series } from '@/db/esquema'
import { NoSePuede, SinPermiso } from '@/modulos/permisos/calculo'
import { t } from '@/textos'
import type { DatosEmpresa } from './esquema'

/** Las rectificativas y las simplificadas llevan series aparte (RD 1619/2012). */
const SERIES = [
  { nombre: 'Facturas', prefijo: 'F', clase: 'factura' }, { nombre: 'Facturas simplificadas', prefijo: 'S', clase: 'simplificada' }, { nombre: 'Rectificativas', prefijo: 'R', clase: 'rectificativa' },
  { nombre: 'Presupuestos', prefijo: 'P', clase: 'presupuesto' }, { nombre: 'Proformas', prefijo: 'PF', clase: 'proforma' }, { nombre: 'Pedidos', prefijo: 'PD', clase: 'pedido' }, { nombre: 'Albaranes', prefijo: 'A', clase: 'albaran' }, { nombre: 'Contratos', prefijo: 'CT', clase: 'contrato' },
] as const

/** Crea la empresa y deja a quien la crea como administrador. */
export async function crearEmpresa(c: ContextoUsuario, datos: DatosEmpresa, extra: { plan?: 'pymes' | 'normal'; modo?: 'completa' | 'simplificada'; esEjemplo?: boolean } = {}): Promise<string> {
  const id = randomUUID()
  await conEmpresa({ ...c, empresaId: id }, async (tx) => {
    await tx.insert(empresas).values({ id, ...datos, ...extra })
    await tx.insert(miembros).values({ empresaId: id, usuarioId: c.usuarioId, rol: 'administrador' })
    await tx.insert(series).values(SERIES.map((s) => ({ ...s, empresaId: id, predeterminada: true })))
  })
  return id
}

export type EmpresaLista = { id: string; razonSocial: string; nombreComercial: string | null; nif: string | null; esEjemplo: boolean; tipo: string; rol: string }

const deLaPersona = (c: ContextoUsuario, enPapelera: boolean) => conUsuario(c, (tx) =>
  tx.select({ id: empresas.id, razonSocial: empresas.razonSocial, nombreComercial: empresas.nombreComercial, nif: empresas.nif, esEjemplo: empresas.esEjemplo, tipo: empresas.tipo, rol: miembros.rol, eliminadoEn: empresas.eliminadoEn })
    .from(empresas)
    .innerJoin(miembros, and(eq(miembros.empresaId, empresas.id), eq(miembros.usuarioId, c.usuarioId)))
    .where(enPapelera ? isNotNull(empresas.eliminadoEn) : isNull(empresas.eliminadoEn))
    .orderBy(asc(empresas.razonSocial)))

export const listarEmpresas = (c: ContextoUsuario) => deLaPersona(c, false)

/** Solo las que puede recuperar: las que administra. */
export const listarPapelera = async (c: ContextoUsuario) =>
  (await deLaPersona(c, true)).filter((e) => e.rol === 'administrador')

/** La empresa y el rol de quien pregunta. Nada si no pertenece a ella o no existe. */
export async function obtenerEmpresa(c: Contexto) {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(c.empresaId)) return null
  return conEmpresa(c, async (tx) => {
    const [fila] = await tx.select({ empresa: empresas, rol: miembros.rol }).from(empresas)
      .innerJoin(miembros, and(eq(miembros.empresaId, empresas.id), eq(miembros.usuarioId, c.usuarioId)))
      .where(eq(empresas.id, c.empresaId))
    return fila ? { ...fila.empresa, rol: fila.rol } : null
  })
}

async function cambiar(c: Contexto, valores: Partial<typeof empresas.$inferInsert>) {
  await conEmpresa(c, async (tx) => {
    // La política de filas solo deja pasar a administradores: si no cambia nada, es que no lo es
    const filas = await tx.update(empresas).set({ ...valores, actualizadoEn: new Date() })
      .where(eq(empresas.id, c.empresaId)).returning({ id: empresas.id })
    if (!filas.length) throw new SinPermiso()
  })
}

export async function editarEmpresa(c: Contexto, datos: DatosEmpresa) {
  // Una sociedad no puede llevar la simplificada: antes hay que pasar a la completa, con sus saldos
  if (datos.tipo !== 'autonomo' && (await obtenerEmpresa(c))?.modo === 'simplificada') throw new NoSePuede(t('modo.antesCompleta'), 'tipo')
  await cambiar(c, datos)
}
export const enviarAPapelera = (c: Contexto) => cambiar(c, { eliminadoEn: new Date() })
export const recuperarEmpresa = (c: Contexto) => cambiar(c, { eliminadoEn: null })

/** Lo que sale en las facturas nuevas. Las emitidas llevan su copia fija. */
export const editarFacturacion = (c: Contexto, d: { iban: string | null; colorFactura: string | null; pieFactura: string | null; tiqueAmplio: boolean; logo?: string | null }) => cambiar(c, d)
/** La base de datos lo rechaza (CU006) si ya hay cuentas abiertas. */
export const editarPlan = (c: Contexto, d: { plan: 'pymes' | 'normal'; longitudCuenta: number }) => cambiar(c, d)
