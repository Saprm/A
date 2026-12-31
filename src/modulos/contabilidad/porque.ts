import { D, euros, numero, sumar } from '@/modulos/dinero/calculo'
import { fecha } from '@/modulos/dinero/fechas'
import type { GrupoIva } from '@/modulos/ventas/tipos'
import { t } from '@/textos'
import { RAIZ } from './calculo'
import type { ApunteLista, AsientoLista } from './servicio'

export type DocumentoPorque = { codigo: string; cliente: string; base: bigint; cuotaIva: bigint; cuotaRetencion: bigint; retencionPct: string; pendiente: bigint; descuento: bigint; desglose: GrupoIva[] }
export type Porque = { que: string; cuentas: (ApunteLista & { texto: string })[]; notas: string[]; despues: string }

/** «¿Por qué?»: textos fijos con los datos reales, sin IA (apartado 7.4). */
export function explicar(a: AsientoLista, d: DocumentoPorque): Porque {
  const comun = { codigo: d.codigo, cliente: d.cliente, fecha: fecha(a.fecha), importe: euros(a.total), base: euros(d.base), iva: euros(d.cuotaIva), retencion: euros(d.cuotaRetencion), pendiente: euros(d.pendiente), pct: numero(d.retencionPct) }
  const es = (x: ApunteLista, raiz: string) => x.cuenta.startsWith(raiz)
  const conRetencion = d.cuotaRetencion > 0n
  const texto = (x: ApunteLista): string => {
    if (a.tipo === 'factura_emitida') {
      if (es(x, RAIZ.clientes)) return t(conRetencion ? 'asientos.factura_cliente_ret' : 'asientos.factura_cliente', comun)
      if (es(x, RAIZ.retenciones)) return t('asientos.factura_retencion', comun)
      if (es(x, RAIZ.ventas)) return t('asientos.factura_ventas')
      if (es(x, RAIZ.servicios)) return t('asientos.factura_servicios')
      const detalle = d.desglose.filter((g) => BigInt(g.cuota) !== 0n).map((g) => `${numero(new D(g.pct))} % de ${euros(BigInt(g.base))} = ${euros(BigInt(g.cuota))}`).join(' y ')
      return t('asientos.factura_iva', { detalle })
    }
    const cliente = es(x, RAIZ.clientes)
    if (a.tipo === 'cobro') return cliente ? t('asientos.cobro_cliente', comun) : t(es(x, RAIZ.caja) ? 'asientos.cobro_tesoreria_caja' : 'asientos.cobro_tesoreria_banco')
    return t(cliente ? 'asientos.anulacion_cliente' : 'asientos.anulacion_tesoreria', comun)
  }
  const [que, despues] = a.tipo === 'factura_emitida' ? [t(conRetencion ? 'asientos.factura_que_ret' : 'asientos.factura_que', comun), t('asientos.factura_despues', comun)]
    : a.tipo === 'cobro' ? [t('asientos.cobro_que', comun), t(d.pendiente > 0n ? 'asientos.cobro_despues_queda' : 'asientos.cobro_despues_cero', comun)]
    : [t('asientos.anulacion_que', comun), t('asientos.anulacion_despues')]
  return {
    que, despues, cuentas: a.apuntes.map((x) => ({ ...x, texto: texto(x) })),
    notas: [t('asientos.cuadra', { total: euros(sumar(a.apuntes.map((x) => x.debe))) }), ...(a.tipo === 'factura_emitida' && d.descuento > 0n ? [t('asientos.factura_descuento', { descuento: euros(d.descuento) })] : []), ...(a.tipo === 'cobro' ? [t('asientos.cobro_ingreso')] : [])],
  }
}
