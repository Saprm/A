import { aCentimos, aEuros, D, redondear, sumar, type Numero } from '@/modulos/dinero/calculo'
import { hoy } from '@/modulos/dinero/fechas'
import type { ClaseCompra, Regimen, SituacionCompra } from './tipos'

export type LineaImporte = { base: bigint; cuota: bigint; deduciblePct: Numero }
export type ResumenCompra = { base: bigint; cuotaIva: bigint; /** IVA que no se recupera: aumenta el gasto. */ noDeducible: bigint; deducible: bigint; /** Lo que debería poner la factura. */ total: bigint }

const abs = (x: bigint) => (x < 0n ? -x : x)
export const cuotaDe = (base: bigint, pct: Numero) => redondear(new D(base.toString()).times(pct).div(100))
export const deducibleDe = (l: LineaImporte) => cuotaDe(l.cuota, l.deduciblePct)

/** Con inversión del sujeto pasivo, el IVA se calcula pero no se le paga al proveedor: no está en el total. */
export function resumir(lineas: LineaImporte[], o: { regimen: Regimen; cuotaRetencion: bigint }): ResumenCompra {
  const base = sumar(lineas.map((l) => l.base)), cuotaIva = sumar(lineas.map((l) => l.cuota)), deducible = sumar(lineas.map(deducibleDe))
  return { base, cuotaIva, deducible, noDeducible: cuotaIva - deducible, total: base + (o.regimen === 'nacional' ? cuotaIva : 0n) - o.cuotaRetencion }
}

/** Saca base e IVA de lo que se ha pagado. La base se redondea y el IVA es lo que falta, para que el total sea el del papel. */
export function desdeTotal(total: bigint, o: { ivaPct: Numero; retencionPct: Numero; regimen: Regimen }) {
  const iva = o.regimen === 'nacional' ? new D(o.ivaPct) : new D(0)
  const base = aCentimos(aEuros(total).times(100).div(iva.plus(100).minus(o.retencionPct)))
  const cuotaRetencion = cuotaDe(base, o.retencionPct)
  return { base, cuotaRetencion, cuota: o.regimen === 'nacional' ? total - base + cuotaRetencion : cuotaDe(base, o.ivaPct) }
}

/** La línea de más importe decide contra qué cuenta va la factura entera. */
export const principal = <L extends { base: bigint }>(lineas: L[]): L | undefined => lineas.reduce<L | undefined>((m, l) => (!m || abs(l.base) > abs(m.base) ? l : m), undefined)

/** Un IVA que no sale de multiplicar la base por su porcentaje, con margen para los redondeos del proveedor. */
export const cuotaRara = (l: { base: bigint; cuota: bigint; ivaPct: Numero }) => abs(l.cuota - cuotaDe(l.base, l.ivaPct)) > 5n

/** Un desplazamiento no se debe a un proveedor: queda en la cuenta de su persona. */
export function situacionCompra(d: { clase: ClaseCompra;  estado: 'borrador' | 'confirmado'; total: bigint; pagado: bigint; vence: string | null }, dia = hoy()): SituacionCompra {
  if (d.estado === 'borrador') return 'borrador'
  if (d.clase === 'desplazamiento') return 'en_cuenta'
  const queda = d.total - d.pagado
  if (queda === 0n) return 'pagada'
  if (queda < 0n) return 'a_favor'
  if (d.vence && d.vence < dia) return 'vencida'
  return d.pagado > 0n ? 'parcial' : 'pendiente'
}
