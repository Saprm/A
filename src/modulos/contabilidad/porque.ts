import { D, euros, numero, sumar } from '@/modulos/dinero/calculo'
import { fecha } from '@/modulos/dinero/fechas'
import type { ClaseCompra, Regimen } from '@/modulos/compras/tipos'
import type { GrupoIva, Motivo } from '@/modulos/ventas/tipos'
import { t } from '@/textos'
import { lado, significado } from './significados'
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
      // La persona ha elegido otra cuenta de ingreso
      if (es(x, '7')) return t('asientos.factura_otro_ingreso', { significado: significado(x.cuenta) })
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

export type GastoPorque = { codigo: string; numero: string | null; proveedor: string; regimen: Regimen; base: bigint; cuotaIva: bigint; noDeducible: bigint; cuotaRetencion: bigint; retencionPct: string; pendiente: bigint; clase: ClaseCompra; /** Quien lo ha pagado de su bolsillo o ha viajado. */ persona: string }

export function explicarGasto(a: AsientoLista, d: GastoPorque): Porque {
  const ajeno = d.regimen !== 'nacional', abono = d.base < 0n, positivo = (x: bigint) => euros(x < 0n ? -x : x)
  const comun = { codigo: d.codigo, proveedor: d.proveedor, persona: d.persona, fecha: fecha(a.fecha), importe: euros(a.total), base: positivo(d.base), iva: positivo(d.cuotaIva), deducible: positivo(d.cuotaIva - d.noDeducible), noDeducible: positivo(d.noDeducible), retencion: positivo(d.cuotaRetencion), pct: numero(d.retencionPct), pendiente: positivo(d.pendiente) }
  const es = (x: ApunteLista, raiz: string) => x.cuenta.startsWith(raiz)
  const proveedor = (x: ApunteLista) => [RAIZ.proveedores, RAIZ.acreedores, RAIZ.inmovilizado, RAIZ.inmovilizadoLargo].some((r) => es(x, r))
  const persona = (x: ApunteLista) => dePersona(x.cuenta), suyo = a.apuntes.some(persona)
  const texto = (x: ApunteLista): string => {
    const v = { ...comun, importe: euros(x.debe || x.haber) }
    if (persona(x)) return t(a.tipo === 'gasto' ? 'porqueGasto.desplazamiento_persona' : a.tipo === 'pago' ? 'porqueGasto.pago_persona' : a.tipo === 'devolucion_gasto' ? 'porqueGasto.reembolso_persona' : 'porqueGasto.anulacion_cuenta', v)
    if (d.clase === 'desplazamiento' && a.tipo === 'gasto') return t('porqueGasto.desplazamiento_gasto', v)
    if (a.tipo === 'pago' || a.tipo === 'devolucion_gasto' || a.tipo === 'anulacion_pago') {
      if (a.tipo === 'anulacion_pago') return t(proveedor(x) ? 'porqueGasto.anulacionPago_proveedor' : 'porqueGasto.anulacionPago_tesoreria', v)
      if (proveedor(x)) return t(a.tipo === 'pago' ? 'porqueGasto.pago_proveedor' : 'porqueGasto.devolucion_proveedor', v)
      return t(a.tipo === 'pago' ? (es(x, RAIZ.caja) ? 'porqueGasto.pago_caja' : 'porqueGasto.pago_banco') : es(x, RAIZ.caja) ? 'porqueGasto.devolucion_caja' : 'porqueGasto.devolucion_banco', v)
    }
    if (a.tipo === 'anulacion_gasto') return t('porqueGasto.anulacion_cuenta', v)
    if (proveedor(x)) return t(abono ? 'porqueGasto.abono_proveedor' : 'porqueGasto.proveedor', v)
    if (es(x, RAIZ.soportado)) return t(abono ? 'porqueGasto.abono_iva' : 'porqueGasto.soportado', v)
    if (es(x, RAIZ.iva)) return t('porqueGasto.repercutido', v)
    if (es(x, RAIZ.practicadas)) return t('porqueGasto.retencion', v)
    return t(abono ? 'porqueGasto.abono_gasto' : es(x, '2') ? 'porqueGasto.activo' : 'porqueGasto.gasto', v)
  }
  const [que, despues] = suyo && a.tipo === 'gasto' ? [t('porqueGasto.desplazamiento_que', comun), t('porqueGasto.persona_despues', comun)]
    : suyo && a.tipo === 'pago' ? [t('porqueGasto.pago_persona_que', comun), t('porqueGasto.persona_despues', comun)]
    : a.tipo === 'gasto' ? [t(abono ? 'porqueGasto.abono_que' : d.cuotaRetencion ? 'porqueGasto.que_ret' : d.cuotaIva ? 'porqueGasto.que' : 'porqueGasto.que_sin_iva', comun), t(abono ? 'porqueGasto.abono_despues' : 'porqueGasto.despues', comun)]
    : a.tipo === 'pago' ? [t('porqueGasto.pago_que', comun), t(d.pendiente ? 'porqueGasto.pago_queda' : 'porqueGasto.pago_cero', comun)]
    : a.tipo === 'devolucion_gasto' ? [t('porqueGasto.devolucion_que', comun), t('porqueGasto.pago_cero', comun)]
    : a.tipo === 'anulacion_pago' ? [t('porqueGasto.anulacionPago_que', comun), t('porqueGasto.anulacion_despues')]
    : [t('porqueGasto.anulacion_que', comun), t('porqueGasto.anulacion_despues')]
  return { que, despues, cuentas: a.apuntes.map((x) => ({ ...x, texto: texto(x) })), notas: [
    t('asientos.cuadra', { total: euros(a.total) }),
    ...(a.tipo === 'gasto' && d.noDeducible ? [t('porqueGasto.nota_no_deducible', comun)] : []), ...(a.tipo === 'gasto' && ajeno ? [t(d.regimen === 'intracomunitaria' ? 'porqueGasto.nota_ue' : 'porqueGasto.nota_inversion')] : []), ...(a.tipo === 'pago' ? [t(suyo ? 'porqueGasto.nota_pago_persona' : 'porqueGasto.nota_pago')] : []),
  ] }
}

const dePersona = (cuenta: string) => [RAIZ.empleado, RAIZ.socio, RAIZ.titular].some((r) => cuenta.startsWith(r))
/** La empresa devuelve a una persona lo que había adelantado. */
export function explicarReembolso(a: AsientoLista): Porque {
  const v = { persona: a.codigo, importe: euros(a.total), fecha: fecha(a.fecha) }, anulado = a.tipo === 'anulacion_reembolso'
  return {
    que: t(anulado ? 'porqueGasto.reembolso_anulado' : 'porqueGasto.reembolso_que', v), despues: t(anulado ? 'porqueGasto.anulacion_despues' : 'porqueGasto.reembolso_despues', v),
    cuentas: a.apuntes.map((x) => ({ ...x, texto: t(anulado ? 'porqueGasto.anulacion_cuenta' : dePersona(x.cuenta) ? 'porqueGasto.reembolso_persona' : x.cuenta.startsWith(RAIZ.caja) ? 'porqueGasto.pago_caja' : 'porqueGasto.pago_banco', { ...v, importe: euros(x.debe || x.haber) }) })),
    notas: [t('asientos.cuadra', { total: euros(a.total) })],
  }
}

/** Un asiento escrito a mano: qué es cada cuenta y qué quiere decir su lado. */
export function explicarManual(a: AsientoLista): Porque {
  const v = { importe: euros(a.total), fecha: fecha(a.fecha), concepto: a.concepto }
  const nombres = (debe: boolean) => a.apuntes.filter((x) => !!x.debe === debe).map((x) => `«${x.nombre}»`), unir = (x: string[]) => (x.length > 3 ? t('asientos.manual_varias', { n: x.length }) : x.join(', ').replace(/, ([^,]*)$/, ' y $1'))
  return {
    que: t(a.anula ? 'asientos.manual_deshace' : 'asientos.manual_que', { ...v, debe: unir(nombres(true)), haber: unir(nombres(false)) }),
    cuentas: a.apuntes.map((x) => ({ ...x, texto: `${significado(x.cuenta)} ${lado(x.cuenta, !!x.debe)}`.trim() })),
    notas: [t('asientos.cuadra', { total: euros(a.total) })],
    despues: t(a.anula ? 'asientos.manual_deshace_despues' : a.anulado ? 'asientos.manual_deshecho' : a.cerrado ? 'asientos.manual_cerrado' : 'asientos.manual_despues'),
  }
}

/** Un asiento de un bien que dura años o de un préstamo. */
export function explicarBien(a: AsientoLista): Porque {
  const v = { nombre: a.codigo, importe: euros(a.total) }, tipo = a.tipo as 'amortizacion'
  return {
    que: t(`porqueBienes.${tipo}_que`, v), despues: t(`porqueBienes.${tipo}_despues`, v), notas: [t('asientos.cuadra', { total: euros(a.total) })],
    cuentas: a.apuntes.map((x) => ({ ...x, texto: `${significado(x.cuenta)} ${lado(x.cuenta, !!x.debe)}`.trim() })),
  }
}

/** Un asiento del cierre del año, o de los que lo preparan. */
export function explicarCierre(a: AsientoLista): Porque {
  const tipo = a.tipo as 'cierre', v = { anio: a.ejercicio, importe: euros(a.total), fecha: fecha(a.fecha) }, pasa = a.tipo === 'cierre' || a.tipo === 'reapertura' || a.tipo === 'regularizacion'
  return {
    que: t(a.anula ? 'porqueCierre.deshace_que' : `porqueCierre.${tipo}_que`, v), despues: t(a.anula ? 'porqueCierre.deshace_despues' : `porqueCierre.${tipo}_despues`, v), notas: [t('asientos.cuadra', { total: euros(a.total) })],
    // Al cerrar, una cuenta no se mueve por lo que le pasa, sino para dejarla a cero o volver a abrirla
    cuentas: a.apuntes.map((x) => ({ ...x, texto: pasa && !a.anula ? t(x.cuenta.startsWith(RAIZ.resultado) && a.tipo === 'regularizacion' ? (x.haber ? 'porqueCierre.gana' : 'porqueCierre.pierde') : a.tipo === 'reapertura' ? 'porqueCierre.abre' : 'porqueCierre.aCero', { importe: euros(x.debe || x.haber) }) : `${significado(x.cuenta)} ${lado(x.cuenta, !!x.debe)}`.trim() })),
  }
}
