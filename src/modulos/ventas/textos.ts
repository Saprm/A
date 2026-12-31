import { numero } from '@/modulos/dinero/calculo'
import { t } from '@/textos'
import { resumenDescuentos, type ResumenDescuentos } from './calculo'
import type { Factura } from './servicio'

/** Las líneas de descuento tal como se leen en pantalla y en el PDF. Vacío si no hay descuentos. */
export function filasDescuentos(r: ResumenDescuentos): [string, bigint][] {
  if (!r.filas.length) return []
  return [
    [t(r.filas.some((x) => x.tipo) ? 'ventas.sinDescuento' : 'pdf.suma'), r.suma],
    ...r.filas.map((x): [string, bigint] => {
      if (x.pct === undefined) return [t(`descuentos.${x.tipo!}`), -x.importe]
      const pct = numero(x.pct)
      return [x.tipo ? t('pdf.descuentoTipoGlobal', { tipo: t(`descuentos.${x.tipo}`), pct }) : t('pdf.descuentoGlobal', { pct }), -x.importe]
    }),
  ]
}

/** Descuentos de una factura guardada. El de toda la factura es lo que falta entre las líneas y la base. */
export const descuentosDe = (f: Pick<Factura, 'lineas' | 'descuento' | 'tipoDescuento' | 'base' | 'cuotaIva' | 'preciosConIva'>) => filasDescuentos(resumenDescuentos(f.lineas, {
  pct: f.descuento, tipo: f.tipoDescuento, importe: f.lineas.reduce((s, l) => s + l.importe, 0n) - f.base - (f.preciosConIva ? f.cuotaIva : 0n),
}))
