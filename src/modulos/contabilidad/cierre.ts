import { and, eq, sql } from 'drizzle-orm'
import type { Contexto, Tx } from '@/db/conexion'
import { ejercicios, empresas, type TipoAsiento } from '@/db/esquema'
import { amortizar, porAmortizarEn } from '@/modulos/activos/servicio'
import { euros, sumar } from '@/modulos/dinero/calculo'
import { finMes, hoy } from '@/modulos/dinero/fechas'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conPermiso } from '@/modulos/permisos/servicio'
import { pasarACorto, porReclasificar } from '@/modulos/prestamos/servicio'
import { t } from '@/textos'
import { apunte, RAIZ, subcuenta, type ApunteNuevo } from './calculo'
import { alRevesDe, apuntesExistencias, apuntesImpuesto, apuntesIva, apuntesRegularizar, calcularImpuesto, limiteBases, regimenPorVentas, saldar, tiposIs, type DatosImpuesto, type FilaExistencias, type Saldos } from './cierre-calculo'
import { saldosEn, type Saldo } from './informes'
import { revisar } from './meses'
import { alReves, asegurarCuentas, asientosDelCierre, crearAsiento, EN_PIE, estaCerrado, nombresDeCuentas } from './servicio'
import { EXISTENCIAS } from './tipos'

/** Un asiento que aún no existe: se enseña antes de crearlo. */
export type Propuesta = { tipo: TipoAsiento; fecha: string; concepto: string; apuntes: ApunteNuevo[] }
export type PropuestaVista = Omit<Propuesta, 'apuntes'> & { apuntes: (ApunteNuevo & { nombre: string })[] }
type Empresa = typeof empresas.$inferSelect

const fin = (anio: number) => `${anio}-12-31`, trimestre = (anio: number, n: number) => finMes(`${anio}-${String(n * 3).padStart(2, '0')}-01`)
/** El saldo entero de cada cuenta, sin separar años. */
const enteros = (lista: Saldo[]): Saldos => lista.map((x) => ({ codigo: x.codigo, saldo: x.saldo + x.previo }))

/** Se bloquea mientras se cierra: dos personas a la vez no hacen el mismo asiento dos veces. */
async function empresaDe(tx: Tx, c: Contexto, bloquear = false) {
  const q = tx.select().from(empresas).where(eq(empresas.id, c.empresaId)), [e] = bloquear ? await q.for('update') : await q
  return e!
}
async function enPie(tx: Tx, c: Contexto, tipo: TipoAsiento, desde: string, hasta: string) {
  const { rows } = await tx.execute<{ id: string; fecha: string; concepto: string }>(sql`select s.id, s.fecha, s.concepto from asientos s where s.empresa_id = ${c.empresaId} and s.tipo = ${tipo} and s.fecha between ${desde} and ${hasta} and ${EN_PIE} order by s.fecha desc, s.numero desc`)
  return rows
}
async function crear(tx: Tx, e: Empresa, p: Propuesta) {
  await asegurarCuentas(tx, e, await nombresDeCuentas(tx, e, p.apuntes.map((a) => a.cuenta)))
  return crearAsiento(tx, e.id, p)
}
const deshacer = async (tx: Tx, c: Contexto, tipo: TipoAsiento, x: { id: string; fecha: string; concepto: string }) => crearAsiento(tx, c.empresaId, { fecha: x.fecha, tipo, concepto: t('cierre.conceptoDeshacer', { concepto: x.concepto }), anulaId: x.id, apuntes: await alReves(tx, x.id) })

// ─── Lo que propone cada paso ───

function proponerIva(e: Empresa, saldos: Saldos, anio: number, n: number, compensar: boolean) {
  const favor = { cuenta: subcuenta(RAIZ.ivaFavor, e.longitudCuenta), saldo: 0n }
  favor.saldo = saldos.find((x) => x.codigo === favor.cuenta)?.saldo ?? 0n
  const apuntes = apuntesIva(saldos, favor, compensar, subcuenta(RAIZ.ivaPagar, e.longitudCuenta))
  return { aFavor: favor.saldo, propuesta: apuntes.length ? { tipo: 'liquidacion_iva' as const, fecha: trimestre(anio, n), concepto: t('cierre.conceptoIva', { n, anio }), apuntes } : null }
}

function proponerExistencias(anio: number, filas: FilaExistencias[]): Propuesta | null {
  const apuntes = apuntesExistencias(filas)
  return apuntes.length ? { tipo: 'existencias', fecha: fin(anio), concepto: t('cierre.conceptoExistencias', { anio }), apuntes } : null
}

/** La cuenta del titular se salda contra su capital (Plan General de Contabilidad, cuentas 102 y 550). */
function proponerTitular(e: Empresa, saldos: Saldos, anio: number): Propuesta | null {
  const suyas = saldos.filter((x) => x.codigo.startsWith(RAIZ.titular) && x.saldo), capital = subcuenta(RAIZ.capitalTitular, e.longitudCuenta), resto = sumar(suyas.map((x) => x.saldo))
  if (!suyas.length) return null
  return { tipo: 'titular', fecha: fin(anio), concepto: t('cierre.conceptoTitular', { anio }), apuntes: [...(resto > 0n ? apunte(capital, 'debe', resto) : []), ...saldar(suyas), ...(resto < 0n ? apunte(capital, 'haber', -resto) : [])] }
}

/** Gastos e ingresos a resultados, todas las cuentas a cero y las mismas el primer día del año siguiente. */
function proponerCierre(e: Empresa, lista: Saldo[], anio: number) {
  const cuenta = subcuenta(RAIZ.resultado, e.longitudCuenta), gastosIngresos = apuntesRegularizar(lista.map((x) => ({ codigo: x.codigo, saldo: x.saldo })), cuenta)
  const despues = new Map(enteros(lista).map((x) => [x.codigo, x.saldo]))
  for (const a of gastosIngresos) despues.set(a.cuenta, (despues.get(a.cuenta) ?? 0n) + a.debe - a.haber)
  const cierre = saldar([...despues].map(([codigo, saldo]) => ({ codigo, saldo })).sort((a, b) => a.codigo.localeCompare(b.codigo)))
  const r: Propuesta[] = []
  if (gastosIngresos.length) r.push({ tipo: 'regularizacion', fecha: fin(anio), concepto: t('cierre.conceptoRegularizar', { anio }), apuntes: gastosIngresos })
  if (cierre.length) r.push({ tipo: 'cierre', fecha: fin(anio), concepto: t('cierre.conceptoCierre', { anio }), apuntes: cierre }, { tipo: 'reapertura', fecha: `${anio + 1}-01-01`, concepto: t('cierre.conceptoApertura', { anio: anio + 1 }), apuntes: alRevesDe(cierre) })
  return r
}

/** El primer año con gastos o ingresos sin pasar a resultados, antes de este. */
async function anteriorAbierto(tx: Tx, c: Contexto, anio: number) {
  const { rows: [x] } = await tx.execute<{ anio: number }>(sql`select ejercicio as anio from (select s.ejercicio, sum(a.debe - a.haber) as saldo from apuntes a join asientos s on s.id = a.asiento_id
    where a.empresa_id = ${c.empresaId} and s.ejercicio < ${anio} and left(a.cuenta, 1) in ('6', '7') group by s.ejercicio, a.cuenta) x where saldo <> 0 order by 1 limit 1`)
  return x?.anio ?? null
}

/** Ventas del año, para saber cómo tributa la sociedad. Sin datos del año anterior se miran las de este. */
const cifraNegocios = (lista: Saldo[]) => -sumar(lista.filter((x) => x.codigo.startsWith('70')).map((x) => x.saldo))
/** Resultado antes de impuestos. */
const antesDeImpuestos = (lista: Saldo[]) => -sumar(lista.filter((x) => /^[67]/.test(x.codigo) && !/^63[038]/.test(x.codigo)).map((x) => x.saldo))
const adelantado = (saldos: Saldos) => saldos.filter((x) => x.codigo.startsWith(RAIZ.retenciones) && x.saldo)
function proponerImpuesto(e: Empresa, saldos: Saldos, anio: number, cuota: bigint): Propuesta | null {
  const de = (raiz: string) => subcuenta(raiz, e.longitudCuenta), apuntes = apuntesImpuesto(cuota, adelantado(saldos), { gasto: de(RAIZ.impuesto), pagar: de(RAIZ.impuestoPagar), devolver: de(RAIZ.impuestoDevolver) })
  return apuntes.length ? { tipo: 'impuesto', fecha: fin(anio), concepto: t('cierre.conceptoImpuesto', { anio }), apuntes } : null
}

// ─── El asistente ───

const conIva = (x: Saldo) => /^47[27]/.test(x.codigo) && x.saldo !== 0n
type TrimestreIva = { n: number; hasta: string; acabado: boolean; /** Lo que quedó a favor de antes. */ aFavor: bigint; propuesta: PropuestaVista | null; /** La misma sin gastar lo que quedó a favor. */ sinCompensar: PropuestaVista | null; /** Queda IVA de otro trimestre anterior. */ falta: boolean }

/** Años con asientos, del más reciente al más antiguo, y cuáles están cerrados. */
export const aniosConAsientos = (c: Contexto) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const e = await empresaDe(tx, c), desde = e.completaDesde ? Number(e.completaDesde.slice(0, 4)) : 0
  const { rows } = await tx.execute<{ anio: number; cerrado: boolean }>(sql`select s.ejercicio as anio, bool_or(s.tipo = 'cierre' and ${EN_PIE}) as cerrado from asientos s where s.empresa_id = ${c.empresaId} and s.ejercicio between ${desde} and ${Number(hoy().slice(0, 4))} group by s.ejercicio order by 1 desc`)
  return rows
})

/** Todo lo que hace falta para pintar el cierre de un año. */
export async function datosCierre(c: Contexto, anio: number) {
  const d = await conPermiso(c, 'contabilidad', 'ver', async (tx) => {
    const e = await empresaDe(tx, c), dia = fin(anio), terminado = dia < hoy(), lista = await saldosEn(tx, c.empresaId, dia), saldos = enteros(lista)
    const nombres = new Map(lista.map((x) => [x.codigo, x.nombre]))
    const ver = async (p: Propuesta | null): Promise<PropuestaVista | null> => {
      if (!p) return null
      for (const [k, v] of await nombresDeCuentas(tx, e, p.apuntes.map((a) => a.cuenta).filter((x) => !nombres.has(x)))) nombres.set(k, v)
      return { ...p, apuntes: p.apuntes.map((a) => ({ ...a, nombre: nombres.get(a.cuenta) ?? '' })) }
    }
    const cerrado = await estaCerrado(tx, c.empresaId, anio)
    const iva: TrimestreIva[] = []
    let falta = (await saldosEn(tx, c.empresaId, fin(anio - 1))).some(conIva)
    for (const n of [1, 2, 3, 4]) {
      const hasta = trimestre(anio, n), p = proponerIva(e, enteros(await saldosEn(tx, c.empresaId, hasta)), anio, n, true)
      // Un trimestre no se hace mientras falte el de antes: su IVA caería en este
      iva.push({ n, hasta, acabado: hasta < hoy(), aFavor: p.aFavor, propuesta: await ver(p.propuesta), sinCompensar: p.aFavor > 0n ? await ver(proponerIva(e, enteros(await saldosEn(tx, c.empresaId, hasta)), anio, n, false).propuesta) : null, falta })
      falta ||= !!p.propuesta
    }
    const mios = await tx.select().from(ejercicios).where(and(eq(ejercicios.empresaId, c.empresaId), eq(ejercicios.anio, anio)))
    const { rows: bloqueados } = await tx.execute<{ mes: string }>(sql`select mes from bloqueos where empresa_id = ${c.empresaId} and reabierto_en is null and mes between ${`${anio}-01-01`} and ${`${anio + 1}-01-01`} order by mes`)
    const existencias = saldos.filter((x) => /^3[0-6]/.test(x.codigo) && x.saldo), general = subcuenta(RAIZ.mercaderias, e.longitudCuenta)
    const filas = [...existencias, ...(existencias.some((x) => x.codigo === general) ? [] : [{ codigo: general, saldo: 0n }])].sort((a, b) => a.codigo.localeCompare(b.codigo))
    const de = (raiz: string) => subcuenta(raiz, e.longitudCuenta), cuentasImpuesto = { gasto: de(RAIZ.impuesto), pagar: de(RAIZ.impuestoPagar), devolver: de(RAIZ.impuestoDevolver) }
    // Las que hacen falta para enseñar en el navegador el asiento mientras se escribe
    for (const [k, v] of await nombresDeCuentas(tx, e, [...filas.map((x) => x.codigo), ...Object.entries(EXISTENCIAS).flat().map(de), ...Object.values(cuentasImpuesto)])) nombres.set(k, v)
    const antes = antesDeImpuestos(lista), anterior = await saldosEn(tx, c.empresaId, fin(anio - 1))
    const ventas = cifraNegocios(anterior) || cifraNegocios(lista)
    return {
      empresa: { tipo: e.tipo }, anio, terminado, cerrado, anterior: await anteriorAbierto(tx, c, anio), siguienteCerrado: await estaCerrado(tx, c.empresaId, anio + 1),
      meses: { bloqueados: bloqueados.filter((x) => x.mes.startsWith(String(anio))).length, diciembre: bloqueados.some((x) => x.mes === `${anio}-12-01`), enero: bloqueados.some((x) => x.mes === `${anio + 1}-01-01`) },
      revision: await revisar(tx, c, dia, `${anio}-01-01`), iva,
      amortizacion: terminado ? (await porAmortizarEn(tx, c.empresaId, dia)).map((x) => ({ ...x, importe: sumar(x.tramos.map((y) => y.importe)) })) : [],
      deudas: terminado ? await porReclasificar(tx, c.empresaId, dia) : [],
      existencias: filas.map((x) => ({ cuenta: x.codigo, nombre: nombres.get(x.codigo) ?? '', saldo: x.saldo })), otras: Object.keys(EXISTENCIAS).map(de).filter((x) => !filas.some((y) => y.codigo === x)).map((x) => ({ cuenta: x, nombre: nombres.get(x) ?? '' })), nombres: Object.fromEntries(nombres), compra: lista.some((x) => /^60/.test(x.codigo) && x.saldo),
      impuesto: { guardado: mios[0]?.impuesto ?? null, antes, adelantado: adelantado(saldos), cuentas: cuentasImpuesto, ventas, regimen: regimenPorVentas(ventas, anio) },
      titular: await ver(proponerTitular(e, saldos, anio)),
      propuestas: cerrado ? [] : await Promise.all(proponerCierre(e, lista, anio).map(async (p) => (await ver(p))!)),
      resultado: -sumar(lista.filter((x) => /^(129|[67])/.test(x.codigo)).map((x) => x.saldo)),
    }
  })
  return { ...d, hechos: await asientosDelCierre(c, anio) }
}
export type DatosCierre = Awaited<ReturnType<typeof datosCierre>>

/** Para todo lo que se apunta el 31 de diciembre. */
function exigirTerminado(anio: number) { if (fin(anio) >= hoy()) throw new NoSePuede(t('cierre.sinTerminar', { anio })) }

// ─── Cada paso ───

export const liquidarIva = (c: Contexto, anio: number, n: number, compensar: boolean) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const e = await empresaDe(tx, c, true), hasta = trimestre(anio, n)
  if (hasta >= hoy()) throw new NoSePuede(t('cierre.trimestreSinAcabar'))
  const antes = finMes(`${n === 1 ? anio - 1 : anio}-${String(n === 1 ? 12 : n * 3 - 3).padStart(2, '0')}-01`)
  if ((await saldosEn(tx, c.empresaId, antes)).some(conIva)) throw new NoSePuede(t('cierre.trimestreAntes'))
  const { propuesta } = proponerIva(e, enteros(await saldosEn(tx, c.empresaId, hasta)), anio, n, compensar)
  if (!propuesta) throw new NoSePuede(t('cierre.nadaIva'))
  await crear(tx, e, propuesta)
})
/** Solo el último: los de después cuentan con lo que quedó a favor en este. */
export const deshacerIva = (c: Contexto, anio: number, n: number) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  await empresaDe(tx, c, true)
  const hasta = trimestre(anio, n), suyos = await enPie(tx, c, 'liquidacion_iva', hasta, hasta)
  if (!suyos.length) throw new NoSePuede(t('manuales.yaDeshecho'))
  if ((await enPie(tx, c, 'liquidacion_iva', hasta, '2100-12-31')).some((x) => x.fecha > hasta)) throw new NoSePuede(t('cierre.ivaDespues'))
  for (const x of suyos) await deshacer(tx, c, 'liquidacion_iva', x)
})

export const amortizarAnio = (c: Contexto, anio: number) => { exigirTerminado(anio); return amortizar(c, fin(anio)) }
export const reclasificarAnio = (c: Contexto, anio: number) => { exigirTerminado(anio); return pasarACorto(c, fin(anio)) }

export const guardarExistencias = (c: Contexto, anio: number, valores: { cuenta: string; valor: bigint }[]) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  exigirTerminado(anio)
  const e = await empresaDe(tx, c, true), saldos = new Map(enteros(await saldosEn(tx, c.empresaId, fin(anio))).map((x) => [x.codigo, x.saldo]))
  if (valores.some((x) => !(`${x.cuenta.slice(0, 2)}0` in EXISTENCIAS) || x.cuenta.length !== e.longitudCuenta)) throw new NoSePuede(t('errores.eligeCuenta'))
  const p = proponerExistencias(anio, valores.map((x) => ({ ...x, saldo: saldos.get(x.cuenta) ?? 0n })))
  if (!p) throw new NoSePuede(t('cierre.existenciasIgual'))
  await crear(tx, e, p)
})

/** Lo que la persona escribe de un año. */
export async function guardarAnio(tx: Tx, c: Contexto, anio: number, d: Partial<Pick<typeof ejercicios.$inferInsert, 'impuesto' | 'memoria'>>) {
  await tx.insert(ejercicios).values({ empresaId: c.empresaId, anio, ...d }).onConflictDoUpdate({ target: [ejercicios.empresaId, ejercicios.anio], set: { ...d, actualizadoEn: new Date() } })
}

export const guardarImpuesto = (c: Contexto, anio: number, d: DatosImpuesto) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  exigirTerminado(anio)
  const e = await empresaDe(tx, c, true), lista = await saldosEn(tx, c.empresaId, fin(anio)), saldos = enteros(lista), antes = antesDeImpuestos(lista), previa = antes + d.ajustes
  if (e.tipo === 'autonomo') throw new NoSePuede(t('cierre.sinSociedades'))
  if ((await enPie(tx, c, 'impuesto', `${anio}-01-01`, fin(anio))).length) throw new NoSePuede(t('cierre.impuestoHecho'))
  if (!tiposIs(d.regimen, anio, d.pct)) throw new NoSePuede(t('cierre.escribeTipo', { anio }), d.regimen === 'otro' ? 'pct' : 'regimen')
  if (d.bases > limiteBases(previa, d.regimen)) throw new NoSePuede(t('cierre.basesDeMas', { importe: euros(limiteBases(previa, d.regimen)) }), 'bases')
  const r = calcularImpuesto(antes, sumar(adelantado(saldos).map((x) => x.saldo)), d, anio), p = proponerImpuesto(e, saldos, anio, BigInt(r.cuota))
  if (p) await crear(tx, e, p)
  await guardarAnio(tx, c, anio, { impuesto: r })
})

export const apuntarTitular = (c: Contexto, anio: number) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  exigirTerminado(anio)
  const e = await empresaDe(tx, c, true), p = proponerTitular(e, enteros(await saldosEn(tx, c.empresaId, fin(anio))), anio)
  if (e.tipo !== 'autonomo' || !p) throw new NoSePuede(t('cierre.nadaTitular'))
  await crear(tx, e, p)
})

/** Deshace el asiento de existencias, el del impuesto o el del titular. */
export const deshacerPaso = (c: Contexto, anio: number, tipo: 'existencias' | 'impuesto' | 'titular') => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  await empresaDe(tx, c, true)
  if (await estaCerrado(tx, c.empresaId, anio)) throw new NoSePuede(t('cierre.anioCerrado', { anio }))
  const suyos = await enPie(tx, c, tipo, `${anio}-01-01`, fin(anio))
  if (!suyos.length && tipo !== 'impuesto') throw new NoSePuede(t('manuales.yaDeshecho'))
  for (const x of suyos) await deshacer(tx, c, tipo, x)
  if (tipo === 'impuesto') await guardarAnio(tx, c, anio, { impuesto: null })
})

/** Cierra el año y abre el siguiente, todo a la vez. */
export const cerrarAnio = (c: Contexto, anio: number) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  exigirTerminado(anio)
  const e = await empresaDe(tx, c, true)
  if (e.modo === 'simplificada') throw new NoSePuede(t('modo.soloCompleta'))
  if (await estaCerrado(tx, c.empresaId, anio)) throw new NoSePuede(t('cierre.yaCerrado', { anio }))
  const antes = await anteriorAbierto(tx, c, anio)
  if (antes) throw new NoSePuede(t('cierre.antes', { anio: antes }))
  const lista = await saldosEn(tx, c.empresaId, fin(anio))
  // Si quedara IVA sin liquidar, pasaría al año siguiente y se mezclaría con el suyo
  if (lista.some(conIva)) throw new NoSePuede(t('cierre.faltaIva'))
  const propuestas = proponerCierre(e, lista, anio)
  if (!propuestas.some((p) => p.tipo === 'cierre')) throw new NoSePuede(t('cierre.nadaQueCerrar'))
  for (const p of propuestas) await crear(tx, e, p)
})

/** Mientras el ejercicio no esté bloqueado. Primero el cierre, porque hasta entonces no se puede tocar nada de ese año. */
export const deshacerCierre = (c: Contexto, anio: number) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  await empresaDe(tx, c, true)
  const [cierre] = await enPie(tx, c, 'cierre', `${anio}-01-01`, fin(anio))
  if (!cierre) throw new NoSePuede(t('cierre.sinCerrar', { anio }))
  if (await estaCerrado(tx, c.empresaId, anio + 1)) throw new NoSePuede(t('cierre.siguienteCerrado', { anio: anio + 1 }))
  await deshacer(tx, c, 'cierre', cierre)
  for (const x of await enPie(tx, c, 'reapertura', `${anio + 1}-01-01`, fin(anio + 1))) await deshacer(tx, c, 'reapertura', x)
  for (const x of await enPie(tx, c, 'regularizacion', `${anio}-01-01`, fin(anio))) await deshacer(tx, c, 'regularizacion', x)
})
