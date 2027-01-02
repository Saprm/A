import { and, asc, eq, sql } from 'drizzle-orm'
import type { Contexto, Tx } from '@/db/conexion'
import { cuentas, empresas, tarjetas } from '@/db/esquema'
import { asientoPago, RAIZ, subcuenta } from '@/modulos/contabilidad/calculo'
import { crearAsiento, cuentaGeneral, siguiente } from '@/modulos/contabilidad/servicio'
import { importe as verImporte } from '@/modulos/dinero/calculo'
import { hoy } from '@/modulos/dinero/fechas'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conGastos, conPermiso } from '@/modulos/permisos/servicio'
import { t } from '@/textos'

export async function tarjetaDe(tx: Tx, c: Contexto, id: string) {
  const [x] = await tx.select().from(tarjetas).where(and(eq(tarjetas.empresaId, c.empresaId), eq(tarjetas.id, id)))
  if (!x) throw new NoSePuede(t('tarjetas.noExiste'), 'medio')
  return x
}

/** Para elegirlas al pagar. Una desactivada solo se enseña donde ya se usó. */
export const tarjetasParaPagar = (c: Contexto) => conGastos(c, 'ver', (tx) => tx.select({ id: tarjetas.id, nombre: tarjetas.nombre, activa: tarjetas.activa }).from(tarjetas).where(eq(tarjetas.empresaId, c.empresaId)).orderBy(asc(tarjetas.nombre)))

export type Tarjeta = { id: string; nombre: string; cuenta: string; activa: boolean; /** Lo que se debe al banco. */ debe: bigint }
export const listarTarjetas = (c: Contexto) => conPermiso(c, 'gastos', 'ver', async (tx) =>
  (await tx.execute<Omit<Tarjeta, 'debe'> & { debe: string }>(sql`select t.id, t.nombre, t.cuenta, t.activa, coalesce((select sum(a.haber - a.debe) from apuntes a where a.empresa_id = t.empresa_id and a.cuenta = t.cuenta), 0) as debe
    from tarjetas t where t.empresa_id = ${c.empresaId} order by not t.activa, sin_tildes(t.nombre)`)).rows.map((x): Tarjeta => ({ ...x, debe: BigInt(x.debe) })))

/** Cada tarjeta nueva estrena cuenta dentro de la 520. */
export const guardarTarjeta = (c: Contexto, id: string | null, d: { nombre?: string; activa?: boolean }) => conPermiso(c, 'gastos', 'cambiar', async (tx) => {
  const [igual] = d.nombre ? await tx.select({ id: tarjetas.id }).from(tarjetas).where(and(eq(tarjetas.empresaId, c.empresaId), sql`sin_tildes(${tarjetas.nombre}) = sin_tildes(${d.nombre})`)) : []
  if (igual && igual.id !== id) throw new NoSePuede(t('tarjetas.yaExiste'), 'nombre')
  if (id) {
    const antes = await tarjetaDe(tx, c, id)
    await tx.update(tarjetas).set({ ...d, actualizadoEn: new Date() }).where(eq(tarjetas.id, id))
    if (d.nombre) await tx.update(cuentas).set({ nombre: t('tarjetas.cuenta', { nombre: d.nombre }), actualizadoEn: new Date() }).where(and(eq(cuentas.empresaId, c.empresaId), eq(cuentas.codigo, antes.cuenta)))
    return id
  }
  const [e] = await tx.select().from(empresas).where(eq(empresas.id, c.empresaId)), nombre = d.nombre!
  let cuenta: string | undefined
  // Una cuenta con ese número puede haberla abierto ya la persona para otra cosa
  while (!cuenta) [cuenta] = (await tx.insert(cuentas).values({ empresaId: c.empresaId, codigo: subcuenta(RAIZ.tarjeta, e!.longitudCuenta, await siguiente(tx, c.empresaId, `cuenta:${RAIZ.tarjeta}`)), nombre: t('tarjetas.cuenta', { nombre }) }).onConflictDoNothing().returning({ codigo: cuentas.codigo })).map((x) => x.codigo)
  return (await tx.insert(tarjetas).values({ empresaId: c.empresaId, nombre, cuenta }).returning({ id: tarjetas.id }))[0]!.id
})

/** El banco pasa el recibo de la tarjeta: sale el dinero y la deuda baja. */
export const cobrarTarjeta = (c: Contexto, id: string, x: { fecha: string; importe: bigint }) => conPermiso(c, 'gastos', 'cambiar', async (tx) => {
  if (x.fecha > hoy()) throw new NoSePuede(t('pagos.fechaFutura'), 'fecha')
  const k = await tarjetaDe(tx, c, id), [e] = await tx.select().from(empresas).where(eq(empresas.id, c.empresaId)), banco = await cuentaGeneral(tx, e!, RAIZ.banco), v = verImporte(x.importe)
  await crearAsiento(tx, c.empresaId, { fecha: x.fecha, tipo: 'manual', concepto: t('tarjetas.concepto', { nombre: k.nombre }), apuntes: asientoPago(x.importe, { tesoreria: banco, proveedor: k.cuenta }), detalle: `${k.cuenta} ${t('contabilidad.debe')} ${v}; ${banco} ${t('contabilidad.haber')} ${v}` })
})
