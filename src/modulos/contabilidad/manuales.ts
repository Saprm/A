import { and, asc, eq, sql } from 'drizzle-orm'
import type { Contexto, Tx } from '@/db/conexion'
import { apuntes, asientos, cuentas, empresas, planCuentas, plantillasAsiento } from '@/db/esquema'
import { importe, sumar } from '@/modulos/dinero/calculo'
import { hoy } from '@/modulos/dinero/fechas'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conPermiso } from '@/modulos/permisos/servicio'
import { t } from '@/textos'
import { cuadra, subcuenta, type ApunteNuevo } from './calculo'
import type { DatosAsiento, DatosPlantilla } from './esquema'
import { alReves, asegurarCuentas, crearAsiento, exigirMesAbierto, nombresDeCuentas } from './servicio'
import type { CuentaOpcion } from './tipos'

export const detallar = (lista: ApunteNuevo[]) => lista.map((a) => `${a.cuenta} ${t(a.debe ? 'contabilidad.debe' : 'contabilidad.haber')} ${importe(a.debe || a.haber)}`).join('; ')

export async function comprobar(tx: Tx, c: Contexto, d: DatosAsiento) {
  const anio = Number(d.fecha.slice(0, 4))
  if (anio < 2000 || anio > Number(hoy().slice(0, 4)) + 1) throw new NoSePuede(t('errores.fecha'), 'fecha')
  if (!cuadra(d.apuntes)) {
    const dif = sumar(d.apuntes.map((a) => a.debe - a.haber))
    throw new NoSePuede(t('manuales.noCuadra', { importe: importe(dif < 0n ? -dif : dif), lado: t(dif > 0n ? 'contabilidad.haber' : 'contabilidad.debe') }))
  }
  const [e] = await tx.select().from(empresas).where(eq(empresas.id, c.empresaId)), nombres = await nombresDeCuentas(tx, e!, d.apuntes.map((a) => a.cuenta))
  const falta = d.apuntes.findIndex((a) => !nombres.has(a.cuenta))
  if (falta >= 0) throw new NoSePuede(t('errores.eligeCuenta'), `apuntes.${falta}.cuenta`)
  await asegurarCuentas(tx, e!, nombres)
}

/** Escribe un asiento a mano o cambia uno que ya estaba. El historial guarda cómo era antes. */
export const guardarManual = (c: Contexto, id: string | null, d: DatosAsiento) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  if (!id) {
    await comprobar(tx, c, d)
    return crearAsiento(tx, c.empresaId, { fecha: d.fecha, tipo: 'manual', concepto: d.concepto, detalle: detallar(d.apuntes), apuntes: d.apuntes })
  }
  const a = await suyo(tx, c, id)
  if (Number(d.fecha.slice(0, 4)) !== a.ejercicio) throw new NoSePuede(t('manuales.otroAnio', { anio: a.ejercicio }), 'fecha')
  await exigirMesAbierto(tx, c.empresaId, d.fecha)
  await comprobar(tx, c, d)
  // Cada cuenta conserva las etiquetas que tenía
  const antes = new Map((await tx.delete(apuntes).where(eq(apuntes.asientoId, id)).returning({ cuenta: apuntes.cuenta, reparto: apuntes.reparto })).map((x) => [x.cuenta, x.reparto]))
  await tx.insert(apuntes).values(d.apuntes.map((x, orden) => ({ reparto: antes.get(x.cuenta), ...x, empresaId: c.empresaId, asientoId: id, orden })))
  await tx.update(asientos).set({ fecha: d.fecha, concepto: d.concepto, detalle: detallar(d.apuntes) }).where(eq(asientos.id, id))
  return id
})

/** Uno escrito a mano que todavía se puede tocar. */
async function suyo(tx: Tx, c: Contexto, id: string) {
  const [a] = await tx.select().from(asientos).where(and(eq(asientos.empresaId, c.empresaId), eq(asientos.id, id))).for('update')
  if (!a || (a.tipo !== 'manual' && a.tipo !== 'apertura')) throw new NoSePuede(t('manuales.automatico'))
  const [otro] = await tx.select({ id: asientos.id }).from(asientos).where(eq(asientos.anulaId, id))
  if (a.anulaId || otro) throw new NoSePuede(t('manuales.yaDeshecho'))
  await exigirMesAbierto(tx, c.empresaId, a.fecha)
  return a
}

/** No se borra: se apunta el contrario, con la misma fecha. */
export const deshacerManual = (c: Contexto, id: string) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const a = await suyo(tx, c, id), contrarios = await alReves(tx, id)
  return crearAsiento(tx, c.empresaId, { fecha: a.fecha, tipo: a.tipo, concepto: t('manuales.conceptoDeshacer', { n: a.numero, concepto: a.concepto }), detalle: detallar(contrarios), anulaId: id, apuntes: contrarios })
})

/** Lo único que se cambia en el asiento de una factura emitida: en qué ingreso se apunta. */
export const cambiarIngreso = (c: Contexto, asientoId: string, de: string, a: string) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const [s] = await tx.select().from(asientos).where(and(eq(asientos.empresaId, c.empresaId), eq(asientos.id, asientoId)))
  if (!s || !['factura_emitida', 'rectificativa'].includes(s.tipo) || !/^7/.test(de) || !/^7/.test(a)) throw new NoSePuede(t('errores.eligeCuenta'), 'cuenta')
  await exigirMesAbierto(tx, c.empresaId, s.fecha)
  const [e] = await tx.select().from(empresas).where(eq(empresas.id, c.empresaId)), nombres = await nombresDeCuentas(tx, e!, [a])
  if (!nombres.size) throw new NoSePuede(t('errores.eligeCuenta'), 'cuenta')
  await asegurarCuentas(tx, e!, nombres)
  await tx.update(apuntes).set({ cuenta: a }).where(and(eq(apuntes.asientoId, asientoId), eq(apuntes.cuenta, de)))
})

// ─── Ayudas para escribir ───

/** Todas las cuentas que se pueden usar: las de la empresa y las del cuadro oficial. Se envían de una vez, para que buscar sea instantáneo. */
export const cuentasParaElegir = (c: Contexto) => conPermiso(c, 'contabilidad', 'ver', async (tx): Promise<CuentaOpcion[]> => {
  const [e] = await tx.select().from(empresas).where(eq(empresas.id, c.empresaId))
  const oficiales = await tx.select({ codigo: planCuentas.codigo, nombre: planCuentas.nombre }).from(planCuentas).where(and(eq(planCuentas.plan, e!.plan), sql`length(${planCuentas.codigo}) >= 3`)).orderBy(asc(planCuentas.codigo))
  const { rows } = await tx.execute<{ cuenta: string; n: number }>(sql`select cuenta, count(*)::int as n from apuntes where empresa_id = ${c.empresaId} group by cuenta`)
  const usos = new Map(rows.map((x) => [x.cuenta, x.n]))
  const todas = new Map<string, CuentaOpcion>()
  // Una cuenta de tres cifras y su primera división dan el mismo número: se queda el nombre más general
  for (const x of oficiales) { const codigo = subcuenta(x.codigo, e!.longitudCuenta); if (!todas.has(codigo)) todas.set(codigo, { codigo, nombre: x.nombre, raiz: x.codigo, usos: 0 }) }
  for (const x of await tx.select().from(cuentas).where(eq(cuentas.empresaId, c.empresaId))) {
    if (x.activa) todas.set(x.codigo, { codigo: x.codigo, nombre: x.nombre, raiz: todas.get(x.codigo)?.raiz ?? x.codigo.slice(0, 3), usos: usos.get(x.codigo) ?? 0 })
    else todas.delete(x.codigo)
  }
  return [...todas.values()]
})

export const listarPlantillas = (c: Contexto) => conPermiso(c, 'contabilidad', 'ver', (tx) => tx.select({ id: plantillasAsiento.id, nombre: plantillasAsiento.nombre, concepto: plantillasAsiento.concepto, apuntes: plantillasAsiento.apuntes }).from(plantillasAsiento).where(eq(plantillasAsiento.empresaId, c.empresaId)).orderBy(asc(sql`sin_tildes(${plantillasAsiento.nombre})`)))

/** Con un nombre que ya existe, la sustituye. */
export const guardarPlantilla = (c: Contexto, d: DatosPlantilla) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  await tx.insert(plantillasAsiento).values({ empresaId: c.empresaId, ...d }).onConflictDoUpdate({ target: [plantillasAsiento.empresaId, plantillasAsiento.nombre], set: { concepto: d.concepto, apuntes: d.apuntes, actualizadoEn: new Date() } })
})
export const borrarPlantilla = (c: Contexto, id: string) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => { await tx.delete(plantillasAsiento).where(and(eq(plantillasAsiento.empresaId, c.empresaId), eq(plantillasAsiento.id, id))) })
