import { aCentimos, D, redondear, repartir, sumar, type Numero } from '@/modulos/dinero/calculo'
import { sumarDias } from '@/modulos/dinero/fechas'
import type { Situacion, TipoDescuento, TipoProducto } from './tipos'

export type LineaCalculo = { cantidad: Numero; precio: Numero; descuento?: Numero; iva: string; ivaPct: Numero; tipo?: TipoProducto }
export type OpcionesCalculo = { descuento?: Numero; preciosConIva?: boolean; retencionPct?: Numero }

export type Grupo = { iva: string; pct: string; base: bigint; cuota: bigint; /** Base repartida entre ventas de productos y servicios. */ ingresos: Record<TipoProducto, bigint> }
export type Calculo = { importes: bigint[]; bruto: bigint; descuento: bigint; grupos: Grupo[]; base: bigint; cuotaIva: bigint; cuotaRetencion: bigint; total: bigint }

/** Cantidad × precio, menos descuento de línea, redondeado. */
export const importeLinea = (l: Pick<LineaCalculo, 'cantidad' | 'precio' | 'descuento'>) =>
  aCentimos(new D(l.cantidad).times(l.precio).times(new D(100).minus(l.descuento ?? 0)).div(100))

/** Reglas del apartado 5.1 de la especificación. */
export function calcular(lineas: LineaCalculo[], o: OpcionesCalculo = {}): Calculo {
  const importes = lineas.map(importeLinea)
  const claves = [...new Set(lineas.map((l) => l.iva))]
  const deGrupo = (iva: string, tipo?: TipoProducto) => sumar(importes.filter((_, i) => lineas[i]!.iva === iva && (!tipo || (lineas[i]!.tipo ?? 'servicio') === tipo)))
  const brutos = claves.map((c) => deGrupo(c))
  const bruto = sumar(brutos)
  const descuento = redondear(new D(bruto.toString()).times(o.descuento ?? 0).div(100))
  const descuentos = repartir(descuento, brutos)
  const grupos = claves.map((iva, i): Grupo => {
    const pct = new D(lineas.find((l) => l.iva === iva)!.ivaPct)
    const neto = brutos[i]! - descuentos[i]!
    // Con precios que ya llevan IVA, la cuota es la diferencia, para que el total sea el mostrado
    const base = o.preciosConIva ? redondear(new D(neto.toString()).times(100).div(pct.plus(100))) : neto
    const cuota = o.preciosConIva ? neto - base : redondear(new D(base.toString()).times(pct).div(100))
    const [producto, servicio] = repartir(base, [deGrupo(iva, 'producto'), deGrupo(iva, 'servicio')])
    return { iva, pct: pct.toString(), base, cuota, ingresos: { producto: producto!, servicio: servicio! } }
  })
  const base = sumar(grupos.map((g) => g.base))
  const cuotaIva = sumar(grupos.map((g) => g.cuota))
  const cuotaRetencion = redondear(new D(base.toString()).times(o.retencionPct ?? 0).div(100))
  return { importes, bruto, descuento, grupos, base, cuotaIva, cuotaRetencion, total: base + cuotaIva - cuotaRetencion }
}

export type ResumenDescuentos = { /** Lo que valdría sin descuentos. */ suma: bigint; filas: { tipo: TipoDescuento | null; /** Solo en el de toda la factura. */ pct?: string; importe: bigint }[] }

/**
 * Descuentos para enseñar encima de la base imponible: los de las líneas, juntos por tipo, y el de toda la factura.
 * Las facturas emitidas antes de que hubiera tipos se siguen enseñando como se emitieron.
 */
export function resumenDescuentos(lineas: { cantidad: Numero; precio: Numero; descuento: Numero; tipoDescuento: TipoDescuento | null; importe: bigint }[], global: { pct: Numero; tipo: TipoDescuento | null; importe: bigint }): ResumenDescuentos {
  const porTipo = new Map<TipoDescuento, bigint>()
  let suma = 0n
  for (const l of lineas) {
    const entero = l.tipoDescuento ? importeLinea({ cantidad: l.cantidad, precio: l.precio }) : l.importe
    suma += entero
    if (l.tipoDescuento && entero !== l.importe) porTipo.set(l.tipoDescuento, (porTipo.get(l.tipoDescuento) ?? 0n) + entero - l.importe)
  }
  return { suma, filas: [
    ...[...porTipo].map(([tipo, importe]) => ({ tipo, importe })),
    ...(global.importe !== 0n ? [{ tipo: global.tipo, pct: new D(global.pct).toString(), importe: global.importe }] : []),
  ] }
}

export type Plazo = { dias: number; pct: string }

/** Reparte el total entre los plazos. Los porcentajes deben sumar 100. */
export function calcularVencimientos(fecha: string, total: bigint, plazos: Plazo[]) {
  const partes = repartir(total, plazos.map((p) => BigInt(new D(p.pct).times(10_000).toFixed(0))))
  return plazos.map((p, i) => ({ fecha: sumarDias(fecha, p.dias), importe: partes[i]! })).filter((v) => v.importe !== 0n)
}

/** Lo cobrado se aplica primero al vencimiento más antiguo. */
export function pendientes(vencimientos: { fecha: string; importe: bigint }[], cobrado: bigint) {
  let resto = cobrado
  return [...vencimientos].sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0)).map((v) => {
    const pagado = resto < v.importe ? resto : v.importe
    resto -= pagado
    return { ...v, pendiente: v.importe - pagado }
  })
}

export function situacion(d: { estado: 'borrador' | 'emitida'; total: bigint; cobrado: bigint; /** Primer vencimiento sin cobrar del todo. */ vence: string | null }, hoy: string): Situacion {
  if (d.estado === 'borrador') return 'borrador'
  if (d.cobrado >= d.total) return 'cobrada'
  if (d.vence && d.vence < hoy) return 'vencida'
  return d.cobrado > 0n ? 'parcial' : 'pendiente'
}
