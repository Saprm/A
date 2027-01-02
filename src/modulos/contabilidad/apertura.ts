import { and, eq, isNull, sql } from 'drizzle-orm'
import type { Contexto, Tx } from '@/db/conexion'
import { apuntes, asientos, contactos, cuentas, empresas, planCuentas } from '@/db/esquema'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conPermiso } from '@/modulos/permisos/servicio'
import { fecha as verFecha } from '@/modulos/dinero/fechas'
import { t } from '@/textos'
import { RAIZ } from './calculo'
import type { DatosAsiento } from './esquema'
import { comprobar, detallar } from './manuales'
import { crearAsiento, exigirMesAbierto, obtenerAsiento } from './servicio'

/** Lo de antes de pasar de la simplificada a la completa ya está dentro de sus saldos iniciales. */
const DESDE = sql`s.fecha >= coalesce((select completa_desde from empresas where id = s.empresa_id), '2000-01-01')`

/** Los saldos iniciales en pie, si los hay. Uno deshecho no cuenta. */
export async function vigente(tx: Tx, empresaId: string) {
  const { rows } = await tx.execute<{ id: string; fecha: string }>(sql`select s.id, s.fecha from asientos s where s.empresa_id = ${empresaId} and ${DESDE} and s.tipo = 'apertura' and s.anula_id is null and not exists (select 1 from asientos x where x.anula_id = s.id) order by s.fecha limit 1`)
  return rows[0] ?? null
}

export async function datosApertura(c: Contexto) {
  const r = await conPermiso(c, 'contabilidad', 'ver', async (tx) => {
    const [e] = await tx.select().from(empresas).where(eq(empresas.id, c.empresaId))
    const oficiales = await tx.select({ codigo: planCuentas.codigo }).from(planCuentas).where(and(eq(planCuentas.plan, e!.plan), sql`length(${planCuentas.codigo}) >= 3`))
    const { rows: [p] } = await tx.execute<{ fecha: string | null }>(sql`select min(s.fecha) as fecha from asientos s where s.empresa_id = ${c.empresaId} and ${DESDE} and s.tipo <> 'apertura'`)
    return { hecha: await vigente(tx, c.empresaId), longitud: e!.longitudCuenta, oficiales: oficiales.map((x) => x.codigo), /** El primer asiento que no es de saldos iniciales. */ primero: p?.fecha ?? null }
  })
  return { ...r, asiento: r.hecha && await obtenerAsiento(c, r.hecha.id) }
}

/** Saldos con los que se empieza a usar el programa. Las cuentas que no existen se abren con el nombre que traen. */
export const guardarApertura = (c: Contexto, d: DatosAsiento, nombres: Record<string, string>) => conPermiso(c, 'contabilidad', 'cambiar', (tx) => abrir(tx, c, d, nombres))
export async function abrir(tx: Tx, c: Contexto, d: DatosAsiento, nombres: Record<string, string>) {
  const [e] = await tx.select().from(empresas).where(eq(empresas.id, c.empresaId)).for('update'), hecha = await vigente(tx, c.empresaId)
  const { rows: [antes] } = await tx.execute<{ fecha: string | null }>(sql`select min(s.fecha) as fecha from asientos s where s.empresa_id = ${c.empresaId} and ${DESDE} and s.tipo <> 'apertura' and s.fecha < ${d.fecha}`)
  // Lo de antes de esa fecha ya está dentro de los saldos: contarlo otra vez lo duplicaría
  if (antes?.fecha) throw new NoSePuede(t('saldos.hayAntes', { fecha: verFecha(antes.fecha) }), 'fecha')
  const oficiales = new Set((await tx.select({ codigo: planCuentas.codigo }).from(planCuentas).where(eq(planCuentas.plan, e!.plan))).map((x) => x.codigo))
  for (const [i, { cuenta }] of d.apuntes.entries()) {
    const nombre = nombres[cuenta]?.trim().slice(0, 200)
    if (!nombre) continue
    if (cuenta.length !== e!.longitudCuenta || ![3, 4, 5].some((n) => oficiales.has(cuenta.slice(0, n)))) throw new NoSePuede(t('cuentas.sinRaiz'), `apuntes.${i}.cuenta`)
    await tx.insert(cuentas).values({ empresaId: c.empresaId, codigo: cuenta, nombre }).onConflictDoNothing()
    // Un cliente o un proveedor con ese mismo nombre se queda con su cuenta de siempre
    const campo = cuenta.startsWith(RAIZ.clientes) ? 'cuentaCliente' : /^4[01]0/.test(cuenta) ? 'cuentaProveedor' : cuenta.startsWith(RAIZ.inmovilizado) ? 'cuentaInmovilizado' : null
    if (!campo || /^0+$/.test(cuenta.slice(3))) continue
    const iguales = await tx.select({ id: contactos.id }).from(contactos).where(and(eq(contactos.empresaId, c.empresaId), isNull(contactos.eliminadoEn), isNull(contactos[campo]), sql`sin_tildes(${contactos.razonSocial}) = sin_tildes(${nombre})`, sql`not exists (select 1 from contactos k where k.empresa_id = ${c.empresaId} and ${cuenta} in (k.cuenta_cliente, k.cuenta_proveedor, k.cuenta_inmovilizado))`))
    if (iguales.length === 1) await tx.update(contactos).set({ [campo]: cuenta }).where(eq(contactos.id, iguales[0]!.id))
  }
  await comprobar(tx, c, d)
  if (!hecha) return crearAsiento(tx, c.empresaId, { fecha: d.fecha, tipo: 'apertura', concepto: t('saldos.concepto'), detalle: detallar(d.apuntes), apuntes: d.apuntes })
  if (d.fecha.slice(0, 4) !== hecha.fecha.slice(0, 4)) throw new NoSePuede(t('manuales.otroAnio', { anio: Number(hecha.fecha.slice(0, 4)) }), 'fecha')
  for (const dia of [hecha.fecha, d.fecha]) await exigirMesAbierto(tx, c.empresaId, dia)
  await tx.delete(apuntes).where(eq(apuntes.asientoId, hecha.id))
  await tx.insert(apuntes).values(d.apuntes.map((x, orden) => ({ ...x, empresaId: c.empresaId, asientoId: hecha.id, orden })))
  await tx.update(asientos).set({ fecha: d.fecha, detalle: detallar(d.apuntes) }).where(eq(asientos.id, hecha.id))
  return hecha.id
}
