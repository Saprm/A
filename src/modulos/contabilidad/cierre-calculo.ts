import { D, redondear, sumar } from '@/modulos/dinero/calculo'
import { apunte, subcuenta, type ApunteNuevo } from './calculo'
import { EXISTENCIAS, type ImpuestoGuardado, type RaizExistencias, type RegimenIs } from './tipos'

/** Debe menos Haber de cada cuenta. */
export type Saldos = { codigo: string; saldo: bigint }[]
/** Los apuntes que dejan a cero esas cuentas, con el Debe primero. */
export const saldar = (lista: Saldos): ApunteNuevo[] => [...lista.filter((x) => x.saldo < 0n), ...lista.filter((x) => x.saldo > 0n)].flatMap((x) => apunte(x.codigo, 'haber', x.saldo))
const total = (lista: Saldos) => sumar(lista.map((x) => x.saldo))

/** IVA de un trimestre: se vacían la 477 y la 472, y la diferencia se debe a Hacienda o queda a favor para más adelante. */
export function apuntesIva(saldos: Saldos, aFavor: { cuenta: string; saldo: bigint }, compensar: boolean, acreedora: string): ApunteNuevo[] {
  const suyas = saldos.filter((x) => /^47[27]/.test(x.codigo) && x.saldo), sale = -total(suyas)
  if (!suyas.length) return []
  const usado = sale > 0n && compensar && aFavor.saldo > 0n ? (aFavor.saldo < sale ? aFavor.saldo : sale) : 0n, [debe, haber] = [saldar(suyas.filter((x) => x.saldo < 0n)), saldar(suyas.filter((x) => x.saldo > 0n))]
  return sale < 0n ? [...debe, ...apunte(aFavor.cuenta, 'debe', -sale), ...haber] : [...debe, ...haber, ...apunte(aFavor.cuenta, 'haber', usado), ...apunte(acreedora, 'haber', sale - usado)]
}

export type FilaExistencias = { cuenta: string; /** Lo que dicen ahora sus cuentas. */ saldo: bigint; /** Lo contado al acabar el año. */ valor: bigint }
/** Cada clase de existencias pasa a valer lo contado. El cambio es gasto si bajan, o menos gasto si suben. */
export const apuntesExistencias = (filas: FilaExistencias[]): ApunteNuevo[] => filas.flatMap(({ cuenta, saldo, valor }) => {
  const cambio = valor - saldo, otra = subcuenta(EXISTENCIAS[`${cuenta.slice(0, 2)}0` as RaizExistencias], cuenta.length)
  return cambio > 0n ? [...apunte(cuenta, 'debe', cambio), ...apunte(otra, 'haber', cambio)] : [...apunte(otra, 'debe', -cambio), ...apunte(cuenta, 'haber', -cambio)]
})

/** Gastos e ingresos del año contra la 129. */
export function apuntesRegularizar(saldos: Saldos, cuentaResultado: string): ApunteNuevo[] {
  const suyas = saldos.filter((x) => /^[67]/.test(x.codigo) && x.saldo), r = total(suyas)
  return [...saldar(suyas.filter((x) => x.saldo < 0n)), ...apunte(cuentaResultado, 'debe', r > 0n ? r : 0n), ...saldar(suyas.filter((x) => x.saldo > 0n)), ...apunte(cuentaResultado, 'haber', r < 0n ? -r : 0n)]
}
export const alRevesDe = (lista: ApunteNuevo[]): ApunteNuevo[] => { const r = lista.map((a) => ({ ...a, debe: a.haber, haber: a.debe })); return [...r.filter((a) => a.debe), ...r.filter((a) => a.haber)] }

// ─── Impuesto de sociedades ───
// Artículo 29.1 y disposición transitoria 44.ª de la Ley 27/2014 (docs/NORMATIVA.md). Antes de 2025 había otros tipos: se escribe el porcentaje a mano

const MILLON = 100_000_000n, TRAMO = 5_000_000n, MICRO: Record<number, [number, number]> = { 2025: [21, 22], 2026: [19, 21] }, REDUCIDA: Record<number, number> = { 2025: 24, 2026: 23, 2027: 22, 2028: 21 }
/** Los dos tramos de una microempresa, o el mismo tipo para todo. */
export function tiposIs(regimen: RegimenIs, anio: number, pct?: string | null): [string, string] | null {
  if (regimen === 'otro') return pct ? [pct, pct] : null
  if (regimen === 'general') return ['25', '25']
  if (regimen === 'nueva') return ['15', '15']
  if (anio < 2025) return null
  const [a, b] = regimen === 'micro' ? MICRO[anio] ?? [17, 20] : [REDUCIDA[anio] ?? 20, REDUCIDA[anio] ?? 20]
  return [String(a), String(b)]
}
export const regimenPorVentas = (ventas: bigint, anio: number): RegimenIs => (anio < 2025 ? 'general' : ventas < MILLON ? 'micro' : ventas < 10n * MILLON ? 'reducida' : 'general')

export type DatosImpuesto = { ajustes: bigint; bases: bigint; regimen: RegimenIs; pct: string | null; deducciones: bigint }
/** Lo más que se puede restar por pérdidas de otros años: el 70 % de la base, o un millón si es más (artículo 26). Las de nueva creación no tienen ese límite. */
export function limiteBases(previa: bigint, regimen: RegimenIs) {
  if (previa <= 0n || regimen === 'nueva') return previa > 0n ? previa : 0n
  const parte = redondear(new D(previa.toString()).times('0.7')), tope = parte > MILLON ? parte : MILLON
  return tope < previa ? tope : previa
}
export function calcularImpuesto(antes: bigint, pagado: bigint, d: DatosImpuesto, anio: number): ImpuestoGuardado {
  const base = antes + d.ajustes - d.bases, tipos = tiposIs(d.regimen, anio, d.pct) ?? ['0', '0'], parte = (x: bigint, pct: string) => new D(x.toString()).times(pct).div(100)
  const entera = base <= 0n ? 0n : redondear(parte(base < TRAMO ? base : TRAMO, tipos[0]).plus(parte(base > TRAMO ? base - TRAMO : 0n, tipos[1]))), cuota = entera > d.deducciones ? entera - d.deducciones : 0n
  return { antes: String(antes), ajustes: String(d.ajustes), bases: String(d.bases), regimen: d.regimen, pct: d.regimen === 'otro' ? d.pct : null, deducciones: String(d.deducciones), base: String(base), cuota: String(cuota), pagado: String(pagado) }
}
/** El gasto, menos lo ya adelantado a Hacienda. Lo que falta se paga, y lo que sobra lo devuelve. */
export function apuntesImpuesto(cuota: bigint, adelantado: Saldos, cuentas: { gasto: string; pagar: string; devolver: string }): ApunteNuevo[] {
  const ya = total(adelantado)
  return [...apunte(cuentas.gasto, 'debe', cuota), ...(ya > cuota ? apunte(cuentas.devolver, 'debe', ya - cuota) : []), ...saldar(adelantado), ...(cuota > ya ? apunte(cuentas.pagar, 'haber', cuota - ya) : [])]
}
