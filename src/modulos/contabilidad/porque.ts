import { D, euros, numero, sumar } from '@/modulos/dinero/calculo'
import { fecha } from '@/modulos/dinero/fechas'
import type { GrupoIva, Motivo } from '@/modulos/ventas/tipos'
import { t } from '@/textos'
import { NUMERO_RECARGO, RAIZ, raizMotivo, subcuenta } from './calculo'
import type { ApunteLista, AsientoLista } from './servicio'

export type DocumentoPorque = { codigo: string; cliente: string; base: bigint; cuotaIva: bigint; cuotaRetencion: bigint; retencionPct: string; pendiente: bigint; descuento: bigint; cuotaRecargo: bigint; suplidos: bigint; /** Solo si corrige otra factura. */ motivo: Motivo | null; original: string | null; desglose: GrupoIva[] }
export type Porque = { que: string; cuentas: (ApunteLista & { texto: string })[]; notas: string[]; despues: string }

/** «¿Por qué?»: textos fijos con los datos reales, sin IA (apartado 7.4). */
export function explicar(a: AsientoLista, d: DocumentoPorque): Porque {
  const comun = { codigo: d.codigo, cliente: d.cliente, fecha: fecha(a.fecha), importe: euros(a.total), base: euros(d.base), iva: euros(d.cuotaIva + d.cuotaRecargo), original: d.original ?? '', motivo: d.motivo ? t(`motivos.${d.motivo}`).toLowerCase().replace('iva', 'IVA') : '', retencion: euros(d.cuotaRetencion), pendiente: euros(d.pendiente), pct: numero(d.retencionPct),
    sumados: t(d.suplidos ? 'asientos.sumaSuplidos' : 'asientos.sumaNormal'), masSuplidos: d.suplidos ? ` + ${euros(d.suplidos)}` : '' }
  const es = (x: ApunteLista, raiz: string) => x.cuenta.startsWith(raiz)
  const esRecargo = (x: ApunteLista) => x.cuenta === subcuenta(RAIZ.iva, x.cuenta.length, NUMERO_RECARGO)
  const detalleIva = () => d.desglose.filter((g) => BigInt(g.cuota) !== 0n).map((g) => `${numero(new D(g.pct))} % de ${euros(BigInt(g.base))} = ${euros(BigInt(g.cuota))}`).join(' y ')
  const conRetencion = d.cuotaRetencion > 0n
  const texto = (x: ApunteLista): string => {
    if (a.tipo === 'factura_emitida') {
      if (es(x, RAIZ.clientes)) return t(conRetencion ? 'asientos.factura_cliente_ret' : 'asientos.factura_cliente', comun)
      if (es(x, RAIZ.retenciones)) return t('asientos.factura_retencion', comun)
      if (es(x, RAIZ.ventas)) return t('asientos.factura_ventas')
      if (es(x, RAIZ.servicios)) return t('asientos.factura_servicios')
      if (es(x, RAIZ.suplidos)) return t('asientos.factura_suplidos')
      if (esRecargo(x)) return t('asientos.factura_recargo', { detalle: d.desglose.filter((g) => g.recargo).map((g) => `${numero(g.recargoPct!)} % de ${euros(BigInt(g.base))} = ${euros(BigInt(g.recargo!))}`).join(' y ') })
      return t('asientos.factura_iva', { detalle: detalleIva() })
    }
    if (a.tipo === 'rectificativa') {
      if (es(x, RAIZ.clientes)) return t(x.haber ? 'asientos.rect_cliente_menos' : 'asientos.rect_cliente_mas', { ...comun, importe: euros(x.haber || x.debe) })
      if (es(x, RAIZ.retenciones)) return t('asientos.rect_retencion')
      if (es(x, RAIZ.iva)) return esRecargo(x) ? t('asientos.rect_recargo') : t('asientos.rect_iva', { detalle: detalleIva() })
      if (es(x, RAIZ.suplidos)) return t('asientos.rect_suplidos')
      const raiz = raizMotivo(d.motivo!)
      return t(raiz === RAIZ.devoluciones ? 'asientos.rect_708' : raiz === RAIZ.prontoPago ? 'asientos.rect_706' : raiz === RAIZ.rappels ? 'asientos.rect_709' : 'asientos.rect_ingreso')
    }
    if (a.tipo === 'devolucion') return es(x, RAIZ.clientes) ? t('asientos.devolucion_cliente', comun) : t(es(x, RAIZ.caja) ? 'asientos.devolucion_tesoreria_caja' : 'asientos.devolucion_tesoreria_banco')
    const cliente = es(x, RAIZ.clientes)
    if (a.tipo === 'cobro') return cliente ? t('asientos.cobro_cliente', comun) : t(es(x, RAIZ.caja) ? 'asientos.cobro_tesoreria_caja' : 'asientos.cobro_tesoreria_banco')
    return t(cliente ? 'asientos.anulacion_cliente' : 'asientos.anulacion_tesoreria', comun)
  }
  const [que, despues] = a.tipo === 'factura_emitida' ? [t(conRetencion ? 'asientos.factura_que_ret' : 'asientos.factura_que', comun), t('asientos.factura_despues', comun)]
    : a.tipo === 'rectificativa' ? [t('asientos.rect_que', comun), t('asientos.rect_despues', comun)]
    : a.tipo === 'devolucion' ? [t('asientos.devolucion_que', comun), t('asientos.devolucion_despues')]
    : a.tipo === 'cobro' ? [t('asientos.cobro_que', comun), t(d.pendiente > 0n ? 'asientos.cobro_despues_queda' : 'asientos.cobro_despues_cero', comun)]
    : [t('asientos.anulacion_que', comun), t('asientos.anulacion_despues')]
  return {
    que, despues, cuentas: a.apuntes.map((x) => ({ ...x, texto: texto(x) })),
    notas: [t('asientos.cuadra', { total: euros(sumar(a.apuntes.map((x) => x.debe))) }), ...(a.tipo === 'factura_emitida' && d.descuento > 0n ? [t('asientos.factura_descuento', { descuento: euros(d.descuento) })] : []), ...(a.tipo === 'factura_emitida' ? [...new Set(d.desglose.map((g) => g.mencion).filter((m) => m !== null))].map((motivo) => t('asientos.factura_sin_iva', { motivo })) : []), ...(a.tipo === 'cobro' ? [t('asientos.cobro_ingreso')] : [])],
  }
}
