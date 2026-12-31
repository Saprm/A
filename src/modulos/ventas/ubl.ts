import { aEuros, D, euros as verImporte, numero, redondear, repartir, sumar } from '@/modulos/dinero/calculo'
import { fecha as verFecha } from '@/modulos/dinero/fechas'
import { esUE, normalizarNifPais } from '@/modulos/paises'
import { t } from '@/textos'
import { importeLinea } from './calculo'
import type { Factura } from './servicio'
import type { Fiscal, FormaPago } from './tipos'

// Factura electrónica en UBL 2.1 según la norma europea EN 16931. Lo que se decidió y por qué, en docs/NORMATIVA.md

type Nodo = string | null | false | undefined | Nodo[]
const texto = (v: string) => v.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const unir = (x: Nodo): string => (Array.isArray(x) ? x.map(unir).join('') : x || '')
/** Un elemento sin contenido no se escribe: la norma los prohíbe. */
const e = (nombre: string, contenido: Nodo, atributos = '') => { const s = unir(contenido); return s ? `<${nombre}${atributos}>${s}</${nombre}>` : '' }
const v = (nombre: string, valor: string | null | undefined, atributos = '') => e(`cbc:${nombre}`, valor ? texto(valor) : null, atributos)
const g = (nombre: string, ...contenido: Nodo[]) => e(`cac:${nombre}`, contenido)
const euros = (nombre: string, c: bigint) => `<cbc:${nombre} currencyID="EUR">${aEuros(c).toFixed(2)}</cbc:${nombre}>`

/** Códigos de la lista UNTDID 4461. */
const MEDIO: Record<FormaPago, string> = { transferencia: '30', efectivo: '10', tarjeta: '48', domiciliacion: '49' }

export type Categoria = { cat: 'S' | 'Z' | 'E' | 'AE' | 'K' | 'G' | 'O'; pct: string; codigo?: string; motivo?: string }
const SUPLIDO = (): Categoria => ({ cat: 'E', pct: '0', codigo: 'VATEX-EU-79-C', motivo: t('ubl.suplido') })

/** Cómo llama la norma europea a cada IVA español. */
export function categoriaDe(d: { iva: string; pct: string; calificacion?: string; mencion: string | null; recargoPct?: string }, soloFuera: boolean): Categoria {
  const motivo = d.mencion ?? undefined
  if (d.iva === 'ue_bienes') return { cat: 'K', pct: '0', codigo: 'VATEX-EU-IC', motivo }
  if (d.iva === 'exportacion') return { cat: 'G', pct: '0', codigo: 'VATEX-EU-G', motivo }
  if (d.iva === 'ue_servicios' || d.calificacion === 'S2') return { cat: 'AE', pct: '0', codigo: 'VATEX-EU-AE', motivo }
  // «No sujeto» no admite otras líneas en la misma factura: acompañado, va como exento con su motivo escrito
  if (d.calificacion?.startsWith('N')) return soloFuera ? { cat: 'O', pct: '0', codigo: 'VATEX-EU-O', motivo } : { cat: 'E', pct: '0', motivo }
  if (d.calificacion?.startsWith('E')) return { cat: 'E', pct: '0', motivo }
  // La norma no tiene sitio para el recargo de equivalencia: se suma al tipo y se explica en una nota
  const pct = new D(d.pct).plus(d.recargoPct ?? 0)
  return pct.isZero() ? { cat: 'Z', pct: '0' } : { cat: 'S', pct: pct.toString() }
}

const impuesto = (nombre: string, c: Categoria, conMotivo = false) => g(nombre, v('ID', c.cat), c.cat !== 'O' && v('Percent', c.pct), conMotivo && [v('TaxExemptionReasonCode', c.codigo), v('TaxExemptionReason', c.motivo)], g('TaxScheme', v('ID', 'VAT')))

/** Los descuentos restan y sus correcciones suman, siempre con el importe en positivo. */
const ajuste = (importe: bigint, razon: string, c?: Categoria) => importe !== 0n && g('AllowanceCharge',
  v('ChargeIndicator', importe < 0n ? 'true' : 'false'), v('AllowanceChargeReason', razon), euros('Amount', importe < 0n ? -importe : importe), c && impuesto('TaxCategory', c))

function parte(f: Fiscal, conIva: boolean) {
  const pais = f.pais || 'ES', nifIva = pais === 'ES' ? `ES${f.nif}` : esUE(pais) ? normalizarNifPais(f.nif, pais) : ''
  return g('Party',
    f.nombreComercial && g('PartyName', v('Name', f.nombreComercial)),
    g('PostalAddress', v('StreetName', f.direccion), v('CityName', f.municipio), v('PostalZone', f.codigoPostal), v('CountrySubentity', f.provincia), g('Country', v('IdentificationCode', pais))),
    conIva && f.nif && nifIva && g('PartyTaxScheme', v('CompanyID', nifIva), g('TaxScheme', v('ID', 'VAT'))),
    g('PartyLegalEntity', v('RegistrationName', f.razonSocial), v('CompanyID', f.nif)),
    (f.telefono || f.email) && g('Contact', v('Telephone', f.telefono), v('ElectronicMail', f.email)))
}

/** Los tiques quedan fuera de la factura electrónica (artículo 4 del RD 238/2026), y con ellos sus correcciones. */
export const admiteUbl = (f: Pick<Factura, 'estado' | 'clase' | 'original' | 'cliente'>) => f.estado === 'emitida' && !!f.cliente && f.clase !== 'simplificada' && f.original?.clase !== 'simplificada'

type Emitida = Pick<Factura, 'codigo' | 'clase' | 'fecha' | 'fechaOperacion' | 'notas' | 'motivo' | 'formaPago' | 'preciosConIva' | 'conRecargo' | 'retencionPct' | 'cuotaRetencion' | 'base' | 'suplidos' | 'total' | 'emisor' | 'original'>
  & { cliente: Fiscal | null; desglose: Factura['desglose']; lineas: Pick<Factura['lineas'][number], 'tipo' | 'concepto' | 'cantidad' | 'precio' | 'descuento' | 'iva' | 'importe'>[]; vencimientos: { fecha: string; importe: bigint; propio: boolean }[] }

export function crearUbl(f: Emitida): string {
  const normales = f.lineas.filter((l) => l.tipo !== 'suplido')
  const soloFuera = f.desglose.every((d) => d.calificacion?.startsWith('N') && d.iva !== 'ue_servicios') && normales.length === f.lineas.length
  const conIva = !soloFuera
  // El recargo es solo de los productos: por eso un mismo IVA puede tener dos grupos
  const grupoDe = (l: Emitida['lineas'][number]) => {
    const suyos = f.desglose.filter((d) => d.iva === l.iva)
    return suyos.find((d) => !!Number(d.recargoPct ?? 0) === (f.conRecargo && l.tipo === 'producto')) ?? suyos[0]!
  }
  const netos = new Map<Emitida['lineas'][number], bigint>(), ajustes: { importe: bigint; c: Categoria }[] = []
  const resumen = new Map<string, { c: Categoria; motivos: Set<string>; codigos: Set<string | undefined>; base: bigint; cuota: bigint }>()
  const anotar = (c: Categoria, base: bigint, cuota: bigint) => {
    const clave = `${c.cat}|${c.pct}`, x = resumen.get(clave) ?? { c, motivos: new Set(), codigos: new Set(), base: 0n, cuota: 0n }
    if (c.motivo) x.motivos.add(c.motivo)
    x.codigos.add(c.codigo); x.base += base; x.cuota += cuota
    resumen.set(clave, x)
  }
  for (const d of f.desglose) {
    const suyas = normales.filter((l) => grupoDe(l) === d), c = categoriaDe(d, soloFuera), base = BigInt(d.base)
    // La norma pide importes sin IVA: si los precios lo llevan, se quita del grupo entero y se reparte entre sus líneas
    const bruto = sumar(suyas.map((l) => l.importe))
    const neto = f.preciosConIva ? redondear(new D(bruto.toString()).times(100).div(new D(d.pct).plus(100))) : bruto
    const partes = f.preciosConIva ? repartir(neto, suyas.map((l) => l.importe)) : suyas.map((l) => l.importe)
    suyas.forEach((l, i) => netos.set(l, partes[i]!))
    ajustes.push({ importe: neto - base, c })
    anotar(c, base, BigInt(d.cuota) + BigInt(d.recargo ?? 0))
  }
  for (const l of f.lineas) if (l.tipo === 'suplido') netos.set(l, l.importe)
  if (normales.length < f.lineas.length) anotar(SUPLIDO(), f.suplidos, 0n)

  const cuotas = sumar([...resumen.values()].map((x) => x.cuota)), sumaLineas = sumar([...netos.values()])
  const rebajas = sumar(ajustes.map((a) => a.importe).filter((x) => x > 0n)), cargos = -sumar(ajustes.map((a) => a.importe).filter((x) => x < 0n))
  const sinIva = f.base + f.suplidos, conTodo = sinIva + cuotas
  const plazos = f.vencimientos.filter((x) => x.propio)
  const recargos = f.desglose.filter((d) => d.recargo)
  const notas = [
    f.notas,
    ...recargos.map((d) => t('ubl.recargo', { iva: numero(d.pct), cuota: verImporte(BigInt(d.cuota)), pct: numero(d.recargoPct!), recargo: verImporte(BigInt(d.recargo!)) })),
    f.cuotaRetencion !== 0n && t('ubl.retencion', { pct: numero(f.retencionPct), importe: verImporte(f.cuotaRetencion) }),
    f.original && f.motivo && t('ubl.rectifica', { codigo: f.original.codigo, fecha: verFecha(f.original.fecha), motivo: t(`motivos.${f.motivo}`) }),
  ].filter((x): x is string => !!x)
  const iban = f.formaPago === 'transferencia' && f.emisor.iban
  const total = f.total > 0n
  const condiciones = plazos.length > 1 ? plazos.map((x) => t('ubl.plazo', { fecha: verFecha(x.fecha), importe: verImporte(x.importe) })).join('; ') : total && !plazos.length ? t('ubl.contado') : null
  const intracomunitaria = resumen.has('K|0')

  return `<?xml version="1.0" encoding="UTF-8"?>\n${e('Invoice', [
    v('CustomizationID', 'urn:cen.eu:en16931:2017'), v('ID', f.codigo), v('IssueDate', f.fecha), plazos.length === 1 && v('DueDate', plazos[0]!.fecha),
    // 384, factura rectificativa; 380, factura (lista L1 de la Orden HAC/1028/2026)
    v('InvoiceTypeCode', f.clase === 'rectificativa' ? '384' : '380'), notas.map((n) => v('Note', n)), v('TaxPointDate', f.fechaOperacion), v('DocumentCurrencyCode', 'EUR'),
    f.original && g('BillingReference', g('InvoiceDocumentReference', v('ID', f.original.codigo), v('IssueDate', f.original.fecha))),
    g('AccountingSupplierParty', parte(f.emisor, conIva)), g('AccountingCustomerParty', parte(f.cliente!, conIva)),
    intracomunitaria && g('Delivery', v('ActualDeliveryDate', f.fechaOperacion ?? f.fecha), g('DeliveryLocation', g('Address', v('StreetName', f.cliente!.direccion), v('CityName', f.cliente!.municipio), v('PostalZone', f.cliente!.codigoPostal), g('Country', v('IdentificationCode', f.cliente!.pais || 'ES'))))),
    total && (f.formaPago !== 'transferencia' || iban) && g('PaymentMeans', v('PaymentMeansCode', MEDIO[f.formaPago]), v('PaymentID', f.codigo), iban && g('PayeeFinancialAccount', v('ID', iban), v('Name', f.emisor.razonSocial))),
    condiciones && g('PaymentTerms', v('Note', condiciones)),
    ajustes.map((a) => ajuste(a.importe, t('ubl.descuento'), a.c)),
    g('TaxTotal', euros('TaxAmount', cuotas), [...resumen.values()].map((x) => g('TaxSubtotal', euros('TaxableAmount', x.base), euros('TaxAmount', x.cuota),
      impuesto('TaxCategory', { ...x.c, motivo: [...x.motivos].join(' ') || undefined, codigo: x.codigos.size === 1 ? x.c.codigo : undefined }, true)))),
    f.cuotaRetencion !== 0n && g('WithholdingTaxTotal', euros('TaxAmount', f.cuotaRetencion), g('TaxSubtotal', euros('TaxableAmount', f.base), euros('TaxAmount', f.cuotaRetencion),
      g('TaxCategory', v('ID', 'S'), v('Percent', new D(f.retencionPct).toString()), g('TaxScheme', v('ID', 'WTH'))))),
    // La retención la paga el cliente a Hacienda: se resta como ya pagada para que lo que queda sea lo que hay que transferir
    g('LegalMonetaryTotal', euros('LineExtensionAmount', sumaLineas), euros('TaxExclusiveAmount', sinIva), euros('TaxInclusiveAmount', conTodo),
      rebajas !== 0n && euros('AllowanceTotalAmount', rebajas), cargos !== 0n && euros('ChargeTotalAmount', cargos), f.cuotaRetencion !== 0n && euros('PrepaidAmount', f.cuotaRetencion), euros('PayableAmount', conTodo - f.cuotaRetencion)),
    f.lineas.map((l, i) => linea(l, i + 1, netos.get(l)!, l.tipo === 'suplido' ? SUPLIDO() : categoriaDe(grupoDe(l), soloFuera), f.preciosConIva && l.tipo !== 'suplido' ? grupoDe(l).pct : '0')),
  ], ' xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"')}\n`
}

/** Un precio negativo no se admite: el signo pasa a la cantidad. */
function linea(l: Emitida['lineas'][number], n: number, neto: bigint, c: Categoria, pct: string) {
  const precio = new D(l.precio).times(100).div(new D(pct).plus(100)), negativo = precio.isNegative()
  const [nombre = '', ...resto] = l.concepto.split('\n')
  const cantidad = new D(l.cantidad).times(negativo ? -1 : 1)
  const sinDescuento = new D(l.descuento).isZero() ? neto : redondear(new D(importeLinea({ cantidad: l.cantidad, precio: l.precio }).toString()).times(100).div(new D(pct).plus(100)))
  return g('InvoiceLine', v('ID', String(n)), v('InvoicedQuantity', cantidad.isZero() ? '0' : cantidad.toFixed(), ' unitCode="C62"'), euros('LineExtensionAmount', neto),
    ajuste(sinDescuento - neto, t('ubl.descuentoLinea', { pct: numero(l.descuento) })),
    g('Item', resto.length > 0 && v('Description', resto.join('\n').trim()), v('Name', nombre.trim() || l.concepto.trim()), impuesto('ClassifiedTaxCategory', c)),
    g('Price', e('cbc:PriceAmount', precio.abs().toDecimalPlaces(6).toFixed(), ' currencyID="EUR"')))
}
