import Decimal from 'decimal.js'

export const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP })
export type Numero = Decimal.Value

/** De euros a céntimos: 2 decimales, mitad hacia fuera del cero. */
export const aCentimos = (euros: Numero) => BigInt(new D(euros).times(100).toFixed(0, Decimal.ROUND_HALF_UP))
export const aEuros = (centimos: bigint) => new D(centimos.toString()).div(100)
export const redondear = (v: Decimal) => BigInt(v.toFixed(0, Decimal.ROUND_HALF_UP))
export const sumar = (xs: Iterable<bigint>) => { let s = 0n; for (const x of xs) s += x; return s }

/**
 * Lo que escribe una persona: «1.234,56», «1234,56» o «1234.56». Nada si no es un número.
 * Un único punto con tres cifras detrás es de miles, como se escribe en España: «1.234» son mil doscientos.
 */
export function leerNumero(texto: string): Decimal | null {
  let s = texto.trim().replace(/[\s €%]/g, '')
  if (/^-?\d{1,3}(\.\d{3})+(,\d*)?$/.test(s)) s = s.replace(/\./g, '')
  s = s.replace(',', '.')
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? new D(s) : null
}

const conMiles = (entero: string) => entero.replace(/\B(?=(\d{3})+(?!\d))/g, '.')

/** 1.234,56 */
export function importe(centimos: bigint) {
  const [e, d] = aEuros(centimos).abs().toFixed(2).split('.')
  return `${centimos < 0n ? '-' : ''}${conMiles(e!)},${d}`
}
export const euros = (centimos: bigint) => `${importe(centimos)} €`

/** Cantidades, precios y porcentajes: sin ceros sobrantes y con un mínimo de decimales. */
export function numero(v: Numero, minimo = 0) {
  const x = new D(v)
  const [e, d = ''] = x.abs().toFixed(Math.max(minimo, x.decimalPlaces())).split('.')
  return `${x.isNegative() && !x.isZero() ? '-' : ''}${conMiles(e!)}${d ? `,${d}` : ''}`
}

/**
 * Reparte un importe en proporción a unos pesos. Cada parte se redondea
 * y el céntimo que sobre o falte va a la de mayor peso.
 */
export function repartir(total: bigint, pesos: bigint[]): bigint[] {
  const suma = sumar(pesos)
  if (!pesos.length) return []
  if (suma === 0n) return pesos.map((_, i) => (i === 0 ? total : 0n))
  const partes = pesos.map((p) => redondear(new D(total.toString()).times(p.toString()).div(suma.toString())))
  const abs = (x: bigint) => (x < 0n ? -x : x)
  const mayor = pesos.reduce((m, p, i) => (abs(p) > abs(pesos[m]!) ? i : m), 0)
  partes[mayor]! += total - sumar(partes)
  return partes
}

/** Para un campo que se puede editar: con coma y sin puntos de miles. */
export const paraEditar = (v: Numero, minimo = 0) => numero(v, minimo).replace(/\./g, '')
