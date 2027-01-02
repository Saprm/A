import { D, redondear } from '@/modulos/dinero/calculo'
import { finMes, inicioMes, sumarMeses } from '@/modulos/dinero/fechas'

/** Lo que hace falta para amortizar en línea recta, en céntimos. */
export type PlanAmortizacion = {
  valor: bigint; /** Lo que valdrá al final. No se amortiza. */ residual: bigint; /** Parte del valor que se gasta en un año, en tanto por ciento. Cero si no se amortiza. */ porcentaje: string
  /** Puesta en marcha. */ inicio: string; /** Lo ya amortizado, y hasta qué día: antes de usar el programa, o antes de cambiar el porcentaje. */ previo: bigint; previoHasta: string | null
}
export type AnioAmortizacion = { anio: number; cuota: bigint; acumulada: bigint; queda: bigint }

/** El primer mes completo desde la puesta en marcha, o el siguiente a lo ya amortizado. */
export const primerMes = (p: Pick<PlanAmortizacion, 'inicio' | 'previoHasta'>) => (p.previoHasta ? sumarMeses(inicioMes(p.previoHasta), 1) : p.inicio.endsWith('-01') ? p.inicio : sumarMeses(inicioMes(p.inicio), 1))
/** Meses de calendario enteros, de un primero de mes a otro día. */
export function mesesCompletos(desde: string, hasta: string) {
  const n = (s: string) => Number(s.slice(0, 4)) * 12 + Number(s.slice(5, 7))
  return Math.max(0, n(hasta) - n(desde) + (hasta === finMes(hasta) ? 1 : 0))
}
/** El último día de un mes acabado, sin pasar del que se pide. */
export const ultimoMesAcabado = (dia: string) => (dia === finMes(dia) ? dia : finMes(sumarMeses(inicioMes(dia), -1)))

/** Todo lo amortizado hasta un día. Se redondea el total y no cada mes, para que al final no sobre ni falte un céntimo. */
export function amortizadoHasta(p: PlanAmortizacion, dia: string): bigint {
  const base = p.valor - p.residual, queda = base - p.previo
  if (queda <= 0n || !Number(p.porcentaje)) return p.previo
  const x = redondear(new D(base.toString()).times(p.porcentaje).times(mesesCompletos(primerMes(p), dia)).div(1200))
  return p.previo + (x > queda ? queda : x)
}

/** Cuadro de amortización, año por año, hasta que no quede nada. */
export function cuadroAmortizacion(p: PlanAmortizacion): AnioAmortizacion[] {
  const base = p.valor - p.residual, r: AnioAmortizacion[] = []
  if (!Number(p.porcentaje)) return r
  for (let anio = Number(primerMes(p).slice(0, 4)), antes = p.previo; antes < base && r.length < 200; anio++) {
    const acumulada = amortizadoHasta(p, `${anio}-12-31`)
    r.push({ anio, cuota: acumulada - antes, acumulada, queda: p.valor - acumulada })
    antes = acumulada
  }
  return r
}

/** De años de vida a tanto por ciento al año, con decimales de sobra: 3 años son 33,333333333. */
export const aPorcentaje = (anios: InstanceType<typeof D>) => new D(100).div(anios).toDecimalPlaces(9).toString()

/** Parte de lo que se amortiza en un año que pasa del máximo fiscal. Hacienda la admite más adelante, no ese año. */
export const pasaDelMaximo = (porcentaje: string, maximo: number) => new D(porcentaje || 0).gt(maximo)

/** Cuentas de amortización, de gasto y de lo que se gana o se pierde al venderlo, según la cuenta del bien. */
export const raicesActivo = (cuenta: string) => (cuenta.startsWith('20') ? { amortizacion: `280${cuenta[2]}`, general: '280', gasto: '680', perdida: '670', beneficio: '770' }
  : cuenta.startsWith('22') ? { amortizacion: '282', general: '282', gasto: '682', perdida: '672', beneficio: '772' }
  : { amortizacion: `281${cuenta[2]}`, general: '281', gasto: '681', perdida: '671', beneficio: '771' })
export const esTerreno = (cuenta: string) => /^2[12]0/.test(cuenta)

/** Lo que falta por apuntar hasta un día: un trozo por cada año, para que cada gasto caiga en el suyo. */
export function porAmortizar(p: PlanAmortizacion, ya: { importe: bigint; hasta: string | null }, hasta: string) {
  const r: { fecha: string; importe: bigint }[] = []
  let antes = ya.importe
  for (let anio = Number((ya.hasta ? sumarMeses(inicioMes(ya.hasta), 1) : primerMes(p)).slice(0, 4)); anio <= Number(hasta.slice(0, 4)); anio++) {
    const fecha = `${anio}-12-31` < hasta ? `${anio}-12-31` : hasta, importe = amortizadoHasta(p, fecha) - antes
    if (importe > 0n && (!ya.hasta || fecha > ya.hasta)) { r.push({ fecha, importe }); antes += importe }
  }
  return r
}
