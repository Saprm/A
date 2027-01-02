import { and, asc, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm'
import type { Contexto, Tx } from '@/db/conexion'
import { asientos, cuentas, cuotas, empresas, prestamos } from '@/db/esquema'
import { apunte, RAIZ } from '@/modulos/contabilidad/calculo'
import { abrirSubcuenta, alReves, crearAsiento, cuentaGeneral, SIN_CIERRE } from '@/modulos/contabilidad/servicio'
import { euros, sumar } from '@/modulos/dinero/calculo'
import { fecha as verFecha, hoy } from '@/modulos/dinero/fechas'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conPermiso } from '@/modulos/permisos/servicio'
import { t } from '@/textos'
import { cortoYLargo, cuadroPrestamo } from './calculo'
import type { DatosCuota, DatosMovimiento, DatosPrestamo } from './esquema'

type Fila = typeof prestamos.$inferSelect
export type Cuota = typeof cuotas.$inferSelect & { /** Lo que queda por devolver después de pagarla. */ queda: bigint }
export type Prestamo = Fila & { cuotas: Cuota[]; /** Lo que falta por devolver. */ pendiente: bigint; corto: bigint; largo: bigint; /** Lo que dicen sus cuentas, a corto y a largo. */ saldoCorto: bigint; saldoLargo: bigint; proxima: Cuota | null; /** Vencidas y sin apuntar. */ atrasadas: number }

const empresaDe = async (tx: Tx, c: Contexto) => (await tx.select().from(empresas).where(eq(empresas.id, c.empresaId)))[0]!

/** Lo que se debe en cada cuenta: Haber menos Debe. */
async function saldos(tx: Tx, empresaId: string, codigos: string[], hasta?: string) {
  if (!codigos.length) return new Map<string, bigint>()
  const { rows } = await tx.execute<{ cuenta: string; saldo: string }>(sql`select a.cuenta, sum(a.haber - a.debe) as saldo from apuntes a join asientos s on s.id = a.asiento_id
    where a.empresa_id = ${empresaId} and a.cuenta = any(${`{${codigos.join(',')}}`}::text[]) and ${SIN_CIERRE} ${hasta ? sql`and s.fecha <= ${hasta}` : sql``} group by a.cuenta`)
  return new Map(rows.map((r) => [r.cuenta, BigInt(r.saldo)]))
}

async function leer(tx: Tx, empresaId: string, id?: string, dia = hoy()): Promise<Prestamo[]> {
  const filas = await tx.select().from(prestamos).where(and(eq(prestamos.empresaId, empresaId), isNull(prestamos.eliminadoEn), id ? eq(prestamos.id, id) : undefined)).orderBy(desc(prestamos.fecha), desc(prestamos.creadoEn))
  if (!filas.length) return []
  const todas = Map.groupBy(await tx.select().from(cuotas).where(inArray(cuotas.prestamoId, filas.map((x) => x.id))).orderBy(asc(cuotas.numero)), (x) => x.prestamoId)
  const s = await saldos(tx, empresaId, filas.flatMap((x) => [x.cuentaCorto, ...(x.cuentaLargo ? [x.cuentaLargo] : [])]))
  return filas.map((p): Prestamo => {
    let queda = p.importe
    const suyas = (todas.get(p.id) ?? []).map((x) => ({ ...x, queda: (queda -= x.capital) })), sinPagar = suyas.filter((x) => !x.asientoId), saldoCorto = s.get(p.cuentaCorto) ?? 0n
    const r = p.clase === 'poliza' ? { corto: saldoCorto, largo: 0n } : cortoYLargo(sinPagar, dia)
    return { ...p, cuotas: suyas, ...r, pendiente: r.corto + r.largo, saldoCorto, saldoLargo: p.cuentaLargo ? s.get(p.cuentaLargo) ?? 0n : 0n, proxima: sinPagar[0] ?? null, atrasadas: sinPagar.filter((x) => x.fecha <= dia).length }
  })
}

async function bloquear(tx: Tx, c: Contexto, id: string, clase: Fila['clase']) {
  await tx.select({ id: prestamos.id }).from(prestamos).where(and(eq(prestamos.empresaId, c.empresaId), eq(prestamos.id, id))).for('update')
  const [p] = await leer(tx, c.empresaId, id)
  if (!p || p.clase !== clase) throw new NoSePuede(t('prestamos.noExiste'))
  return p
}

export const listarPrestamos = (c: Contexto) => conPermiso(c, 'contabilidad', 'ver', (tx) => leer(tx, c.empresaId))

export type MovimientoPoliza = { id: string; fecha: string; numero: number; concepto: string; importe: bigint; anulado: boolean }
export const obtenerPrestamo = (c: Contexto, id: string) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const [p] = await leer(tx, c.empresaId, id)
  if (!p) return null
  const { rows } = p.clase === 'poliza' ? await tx.execute<Omit<MovimientoPoliza, 'importe'> & { importe: string }>(sql`select s.id, s.fecha, s.numero, s.concepto, (select sum(debe) from apuntes where asiento_id = s.id) as importe, exists (select 1 from asientos x where x.anula_id = s.id) as anulado
    from asientos s where s.prestamo_id = ${id} and s.anula_id is null order by s.fecha desc, s.numero desc limit 100`) : { rows: [] }
  return { ...p, movimientos: rows.map((x): MovimientoPoliza => ({ ...x, importe: BigInt(x.importe) })) }
})

/** Cuentas con deudas a bancos que aún no son de ningún préstamo, para un préstamo que ya venía de antes. */
export const cuentasDePrestamo = (c: Contexto) => conPermiso(c, 'contabilidad', 'ver', async (tx) => (await tx.execute<{ codigo: string; nombre: string; saldo: string }>(sql`select k.codigo, k.nombre, coalesce((select sum(a.haber - a.debe) from apuntes a where a.empresa_id = k.empresa_id and a.cuenta = k.codigo), 0) as saldo from cuentas k
  where k.empresa_id = ${c.empresaId} and k.codigo ~ '^(17[0127]|52[07]0|5201|521)' and not exists (select 1 from prestamos p where p.empresa_id = k.empresa_id and k.codigo in (p.cuenta_corto, p.cuenta_largo)) and not exists (select 1 from tarjetas x where x.empresa_id = k.empresa_id and x.cuenta = k.codigo) order by k.codigo`)).rows.map((x) => ({ ...x, saldo: BigInt(x.saldo) })).filter((x) => x.saldo > 0n))

export const crearPrestamo = (c: Contexto, d: DatosPrestamo) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const e = await empresaDe(tx, c), poliza = d.clase === 'poliza', anio = Number(d.fecha.slice(0, 4))
  if (anio < 1990 || (!d.yaEstaba && !poliza && d.fecha > hoy())) throw new NoSePuede(t('pagos.fechaFutura'), 'fecha')
  const elegidas = d.yaEstaba ? [d.cuentaLargo, d.cuentaCorto].filter((x) => x !== null) : []
  if (elegidas.length) {
    const s = await saldos(tx, c.empresaId, elegidas), hay = sumar(elegidas.map((x) => s.get(x) ?? 0n))
    if (new Set(elegidas).size !== elegidas.length || (await tx.select({ x: cuentas.codigo }).from(cuentas).where(and(eq(cuentas.empresaId, c.empresaId), inArray(cuentas.codigo, elegidas)))).length !== elegidas.length) throw new NoSePuede(t('errores.eligeCuenta'), 'cuentaLargo')
    if (!poliza && hay !== d.importe) throw new NoSePuede(t('prestamos.noCoincide', { saldo: euros(hay), importe: euros(d.importe) }), 'importe')
  }
  const corto = (d.yaEstaba && d.cuentaCorto) || await abrirSubcuenta(tx, e, poliza ? RAIZ.tarjeta : RAIZ.prestamo, t(poliza ? 'prestamos.cuentaPoliza' : 'prestamos.cuentaCorto', { nombre: d.nombre }))
  const largo = poliza ? null : (d.yaEstaba && d.cuentaLargo) || await abrirSubcuenta(tx, e, RAIZ.prestamoLargo, t('prestamos.cuentaLargo', { nombre: d.nombre }))
  const cuadro = poliza ? [] : cuadroPrestamo({ pendiente: d.importe, tipo: d.tipoInteres, cuotas: d.cuotas, primera: d.primera, cada: d.cada, carencia: d.carencia })
  const [p] = await tx.insert(prestamos).values({ empresaId: c.empresaId, clase: d.clase, nombre: d.nombre, importe: d.importe, fecha: d.fecha, tipoInteres: d.tipoInteres, cada: poliza ? null : d.cada, vence: poliza ? d.vence : cuadro.at(-1)!.fecha, cuentaCorto: corto, cuentaLargo: largo }).returning({ id: prestamos.id })
  if (cuadro.length) await tx.insert(cuotas).values(cuadro.map((x) => ({ empresaId: c.empresaId, prestamoId: p!.id, numero: x.numero, fecha: x.fecha, capital: x.capital, interes: x.interes, tipoInteres: d.tipoInteres })))
  if (!d.yaEstaba && (!poliza || d.comision)) {
    const r = poliza ? { corto: 0n, largo: 0n } : cortoYLargo(cuadro, d.fecha), banco = await cuentaGeneral(tx, e, RAIZ.banco), recibido = poliza ? 0n : d.importe
    const asientoId = await crearAsiento(tx, c.empresaId, { fecha: d.fecha, tipo: poliza ? 'poliza' : 'prestamo', prestamoId: p!.id, concepto: t(poliza ? 'prestamos.conceptoComision' : 'prestamos.concepto', { nombre: d.nombre }),
      apuntes: [...(d.comision ? apunte(await cuentaGeneral(tx, e, RAIZ.comisiones), 'debe', d.comision) : []), ...apunte(banco, recibido - d.comision > 0n ? 'debe' : 'haber', recibido > d.comision ? recibido - d.comision : d.comision - recibido), ...apunte(corto, 'haber', r.corto), ...(largo ? apunte(largo, 'haber', r.largo) : [])] })
    await tx.update(prestamos).set({ asientoId }).where(eq(prestamos.id, p!.id))
  }
  return p!.id
})

export const cambiarNombre = (c: Contexto, id: string, nombre: string) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const [p] = await tx.update(prestamos).set({ nombre, actualizadoEn: new Date() }).where(and(eq(prestamos.empresaId, c.empresaId), eq(prestamos.id, id), isNull(prestamos.eliminadoEn))).returning()
  if (!p) throw new NoSePuede(t('prestamos.noExiste'))
})

/** Se deshace el asiento de entrada del dinero. Con cuotas o movimientos apuntados, hay que deshacerlos antes. */
export const eliminarPrestamo = (c: Contexto, id: string) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const [suyo] = await leer(tx, c.empresaId, id), p = await bloquear(tx, c, id, suyo?.clase ?? 'prestamo')
  const { rows: vivos } = await tx.execute<{ id: string; fecha: string }>(sql`select s.id, s.fecha from asientos s where s.prestamo_id = ${id} and s.anula_id is null and not exists (select 1 from asientos x where x.anula_id = s.id)`)
  if (vivos.some((x) => x.id !== p.asientoId)) throw new NoSePuede(t('prestamos.conMovimientos'))
  for (const x of vivos) await deshacerAsiento(tx, c, p, x.id, x.fecha)
  await tx.update(prestamos).set({ eliminadoEn: new Date() }).where(eq(prestamos.id, id))
})

const deshacerAsiento = async (tx: Tx, c: Contexto, p: Pick<Fila, 'id' | 'nombre'>, asientoId: string, fecha: string) =>
  crearAsiento(tx, c.empresaId, { fecha, tipo: 'anulacion_prestamo', prestamoId: p.id, anulaId: asientoId, concepto: t('prestamos.conceptoDeshacer', { nombre: p.nombre }), apuntes: await alReves(tx, asientoId) })

// ─── Cuotas ───

/** Vuelve a calcular las que quedan, en sus mismas fechas. */
async function recalcular(tx: Tx, p: Prestamo, resto: Cuota[], pendiente: bigint, tipo: string) {
  if (!resto.length) return
  const carencia = resto.findIndex((x) => x.capital > 0n)
  const nuevas = cuadroPrestamo({ pendiente, tipo, cuotas: resto.length, primera: resto[0]!.fecha, cada: p.cada!, carencia: Math.max(0, carencia), numero: resto[0]!.numero })
  await tx.delete(cuotas).where(inArray(cuotas.id, resto.map((x) => x.id)))
  await tx.insert(cuotas).values(nuevas.map((x, i) => ({ empresaId: p.empresaId, prestamoId: p.id, numero: x.numero, fecha: resto[i]!.fecha, capital: x.capital, interes: x.interes, tipoInteres: tipo })))
}

/** La siguiente sin pagar. Si el banco ha cobrado más o menos capital, las demás se vuelven a calcular. */
export const pagarCuota = (c: Contexto, id: string, d: DatosCuota) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const p = await bloquear(tx, c, id, 'prestamo'), x = p.proxima
  if (!x) throw new NoSePuede(t('prestamos.pagado'))
  if (d.fecha > hoy()) throw new NoSePuede(t('pagos.fechaFutura'), 'fecha')
  if (d.fecha < p.fecha) throw new NoSePuede(t('errores.primeraCuota'), 'fecha')
  if (d.capital > p.pendiente) throw new NoSePuede(t('prestamos.demasiado', { importe: euros(p.pendiente) }), 'capital')
  const resto = p.cuotas.filter((k) => !k.asientoId && k.id !== x.id), e = await empresaDe(tx, c)
  if (!resto.length && d.capital !== p.pendiente) throw new NoSePuede(t('prestamos.ultima', { importe: euros(p.pendiente) }), 'capital')
  // Lo que aún no se ha pasado a corto plazo sale directamente de la cuenta de largo
  const corto = p.saldoCorto >= d.capital || p.saldoLargo <= 0n ? d.capital : p.saldoCorto > 0n ? p.saldoCorto : 0n
  const asientoId = await crearAsiento(tx, c.empresaId, {
    fecha: d.fecha, tipo: 'cuota', prestamoId: id, concepto: t('prestamos.conceptoCuota', { n: x.numero, nombre: p.nombre }),
    apuntes: [...apunte(p.cuentaCorto, 'debe', corto), ...apunte(p.cuentaLargo!, 'debe', d.capital - corto), ...apunte(await cuentaGeneral(tx, e, RAIZ.intereses), 'debe', d.interes), ...apunte(await cuentaGeneral(tx, e, RAIZ.banco), 'haber', d.capital + d.interes)],
  })
  await tx.update(cuotas).set({ capital: d.capital, interes: d.interes, pagadaEn: d.fecha, asientoId }).where(eq(cuotas.id, x.id))
  if (d.capital !== x.capital) {
    const queda = p.pendiente - d.capital
    // Con todo devuelto antes de tiempo ya no hay más cuotas
    if (queda) await recalcular(tx, p, resto, queda, p.tipoInteres); else if (resto.length) await tx.delete(cuotas).where(inArray(cuotas.id, resto.map((k) => k.id)))
  }
})

export const deshacerCuota = (c: Contexto, id: string) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const p = await bloquear(tx, c, id, 'prestamo'), x = p.cuotas.findLast((k) => k.asientoId)
  if (!x) throw new NoSePuede(t('prestamos.sinCuotas'))
  await deshacerAsiento(tx, c, p, x.asientoId!, x.pagadaEn!)
  await tx.update(cuotas).set({ pagadaEn: null, asientoId: null }).where(eq(cuotas.id, x.id))
})

/** El banco cambia el interés: se recalculan las cuotas que vencen desde ese día. */
export const revisarTipo = (c: Contexto, id: string, d: { tipoInteres: string; desde: string }) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const p = await bloquear(tx, c, id, 'prestamo'), resto = p.cuotas.filter((x) => !x.asientoId && x.fecha >= d.desde)
  if (!resto.length) throw new NoSePuede(t('prestamos.sinCuotasDesde'), 'desde')
  await recalcular(tx, p, resto, sumar(resto.map((x) => x.capital)), d.tipoInteres)
  await tx.update(prestamos).set({ tipoInteres: d.tipoInteres, actualizadoEn: new Date() }).where(eq(prestamos.id, id))
})

// ─── De largo a corto plazo ───

export type Reclasificacion = { id: string; nombre: string; importe: bigint; cuentaCorto: string; cuentaLargo: string }
/** Lo que vence en los doce meses siguientes y todavía está en la cuenta de largo plazo. */
export async function porReclasificar(tx: Tx, empresaId: string, dia: string): Promise<Reclasificacion[]> {
  const lista = (await leer(tx, empresaId, undefined, dia)).filter((p) => p.clase === 'prestamo'), s = await saldos(tx, empresaId, lista.flatMap((p) => [p.cuentaCorto, p.cuentaLargo!]), dia)
  return lista.flatMap((p) => {
    const falta = p.corto - (s.get(p.cuentaCorto) ?? 0n), queda = s.get(p.cuentaLargo!) ?? 0n, importe = falta < queda ? falta : queda
    return importe > 0n ? [{ id: p.id, nombre: p.nombre, importe, cuentaCorto: p.cuentaCorto, cuentaLargo: p.cuentaLargo! }] : []
  })
}
export const pasarACorto = (c: Contexto, dia: string, id?: string) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  if (dia > hoy()) throw new NoSePuede(t('pagos.fechaFutura'), 'fecha')
  await tx.select({ id: prestamos.id }).from(prestamos).where(eq(prestamos.empresaId, c.empresaId)).for('update')
  const lista = (await porReclasificar(tx, c.empresaId, dia)).filter((x) => !id || x.id === id)
  if (!lista.length) throw new NoSePuede(t('prestamos.nadaACorto'))
  for (const x of lista) await crearAsiento(tx, c.empresaId, { fecha: dia, tipo: 'reclasificacion', prestamoId: x.id, concepto: t('prestamos.conceptoCorto', { nombre: x.nombre, fecha: verFecha(dia) }), apuntes: [...apunte(x.cuentaLargo, 'debe', x.importe), ...apunte(x.cuentaCorto, 'haber', x.importe)] })
  return lista.length
})

// ─── Pólizas de crédito ───

export const moverPoliza = (c: Contexto, id: string, d: DatosMovimiento) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const p = await bloquear(tx, c, id, 'poliza'), e = await empresaDe(tx, c), banco = await cuentaGeneral(tx, e, RAIZ.banco)
  if (d.fecha > hoy()) throw new NoSePuede(t('pagos.fechaFutura'), 'fecha')
  if (d.que === 'disponer' && p.pendiente + d.importe > p.importe) throw new NoSePuede(t('prestamos.sinLimite', { importe: euros(p.importe - p.pendiente) }), 'importe')
  if (d.que === 'devolver' && d.importe > p.pendiente) throw new NoSePuede(t('prestamos.demasiado', { importe: euros(p.pendiente) }), 'importe')
  const [debe, haber] = d.que === 'disponer' ? [banco, p.cuentaCorto] : [d.que === 'devolver' ? p.cuentaCorto : await cuentaGeneral(tx, e, RAIZ.intereses), banco]
  return crearAsiento(tx, c.empresaId, { fecha: d.fecha, tipo: 'poliza', prestamoId: id, concepto: t(`prestamos.concepto_${d.que}`, { nombre: p.nombre }), apuntes: [...apunte(debe, 'debe', d.importe), ...apunte(haber, 'haber', d.importe)] })
})

export const deshacerMovimiento = (c: Contexto, id: string, asientoId: string) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const p = await bloquear(tx, c, id, 'poliza'), [a] = await tx.select().from(asientos).where(and(eq(asientos.empresaId, c.empresaId), eq(asientos.prestamoId, id), eq(asientos.id, asientoId), isNull(asientos.anulaId)))
  const [otro] = a ? await tx.select({ id: asientos.id }).from(asientos).where(eq(asientos.anulaId, a.id)) : []
  if (!a || otro) throw new NoSePuede(t('manuales.yaDeshecho'))
  await deshacerAsiento(tx, c, p, a.id, a.fecha)
})

/** Cuotas vencidas hasta un día y sin apuntar. Para el resumen del mes. */
export const cuotasSinApuntar = async (tx: Tx, empresaId: string, hasta: string) => (await tx.select({ id: cuotas.id }).from(cuotas).innerJoin(prestamos, eq(prestamos.id, cuotas.prestamoId)).where(and(eq(cuotas.empresaId, empresaId), isNull(cuotas.asientoId), isNotNull(prestamos.cada), isNull(prestamos.eliminadoEn), sql`${cuotas.fecha} <= ${hasta}`))).length
