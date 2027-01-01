import { aCentimos } from '@/modulos/dinero/calculo'
import { esFecha } from '@/modulos/dinero/fechas'
import { normalizarNif } from '@/modulos/nif/calculo'
import { PAISES, UNION_EUROPEA } from '@/modulos/paises'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { t } from '@/textos'
import type { Duda, Leido, ModoLectura, ProveedorLeido } from './tipos'

// Facturas electrónicas recibidas. No hay nada que adivinar: cada dato tiene su etiqueta.
// Facturae: https://www.facturae.gob.es/formato/ultima-version. UBL: norma europea EN 16931

type Nodo = { get(x: string): Nodo | null; find(x: string): Nodo[]; content: string; name: string }
/** «Parties/SellerParty» sin importar los prefijos que haya puesto cada programa. */
const ruta = (r: string) => `./${r.split('/').map((x) => (x.startsWith('@') ? x : `*[local-name()='${x}']`)).join('/')}`
const texto = (n: Nodo | null | undefined, r: string) => n?.get(ruta(r))?.content.replace(/\s+/g, ' ').trim() || null
const todos = (n: Nodo | null | undefined, r: string) => n?.find(ruta(r)) ?? []
const dinero = (v: string | null) => (v && /^[-+]?\d{1,12}(\.\d+)?$/.test(v) ? aCentimos(v) : 0n)
const dia = (v: string | null) => (v && esFecha(v.slice(0, 10)) ? v.slice(0, 10) : null)
const sinEs = (nif: string) => normalizarNif(nif).replace(/^ES(?=[A-Z0-9]{9}$)/, '')

type Grupo = { pct: number; base: bigint; cuota: bigint; /** Recargo de equivalencia, en su propia cifra. */ recargo?: bigint }
/** Lo que no es 21, 10 o 4 % se apunta entero como «Sin IVA»: así el total cuadra y la persona decide. */
function lineasDe(grupos: Grupo[], dudas: Set<Duda>) {
  const r = new Map<string, { base: bigint; iva: string; cuota: bigint }>()
  const poner = (iva: string, base: bigint, cuota: bigint) => { const a = r.get(iva); if (base || cuota) r.set(iva, { iva, base: (a?.base ?? 0n) + base, cuota: (a?.cuota ?? 0n) + cuota }) }
  for (const g of grupos) {
    if ([21, 10, 4].includes(g.pct)) poner(`iva${g.pct}`, g.base, g.cuota)
    else poner('exenta20', g.base + g.cuota, 0n)
    if (g.recargo) poner('exenta20', g.recargo, 0n)
    if (g.recargo || (g.cuota && ![21, 10, 4].includes(g.pct))) dudas.add('lineas')
  }
  return [...r.values()]
}
const RETENCIONES = ['15', '7', '19', '2', '1']
const retencionDe = (base: bigint, cuota: bigint) => RETENCIONES.find((p) => { const d = (base * BigInt(p)) / 100n - cuota; return d >= -2n && d <= 2n }) ?? null

function deFacturae(raiz: Nodo, dudas: Set<Duda>): Omit<Leido, 'conDatos' | 'dudas' | 'nifs'> & { comprador: string | null } {
  const facturas = todos(raiz, 'Invoices/Invoice')
  if (facturas.length !== 1) throw new NoSePuede(t('escaner.variasFacturas', { n: facturas.length }))
  const f = facturas[0]!, de = raiz.get(ruta('Parties/SellerParty')), legal = de?.get(ruta('LegalEntity')), persona = de?.get(ruta('Individual')), quien = legal ?? persona, casa = quien?.get(ruta('AddressInSpain'))
  const grupos = todos(f, 'TaxesOutputs/Tax').map((x): Grupo => ({ pct: Number(texto(x, 'TaxRate')), base: dinero(texto(x, 'TaxableBase/TotalAmount')), cuota: dinero(texto(x, 'TaxAmount/TotalAmount')), recargo: dinero(texto(x, 'EquivalenceSurchargeAmount/TotalAmount')) }))
  const retenido = todos(f, 'TaxesWithheld/Tax').map((x) => ({ pct: Number(texto(x, 'TaxRate')), cuota: dinero(texto(x, 'TaxAmount/TotalAmount')) })).filter((x) => x.cuota)
  if (retenido.length > 1 || (retenido[0] && !RETENCIONES.includes(String(retenido[0].pct)))) dudas.add('retencion')
  // Una rectificativa puede sustituir a la original entera en vez de restar: hay que mirarla
  if (f.get(ruta('InvoiceHeader/Corrective'))) dudas.add('total')
  const serie = texto(f, 'InvoiceHeader/InvoiceSeriesCode'), numero = texto(f, 'InvoiceHeader/InvoiceNumber'), nif = texto(de, 'TaxIdentification/TaxIdentificationNumber')
  const proveedor: ProveedorLeido = {
    nombre: (legal ? texto(legal, 'CorporateName') : ['Name', 'FirstSurname', 'SecondSurname'].map((x) => texto(persona, x)).filter(Boolean).join(' ')) ?? '', nif: nif && sinEs(nif), pais: casa || !nif ? 'ES' : paisDe(nif),
    ...(casa ? { direccion: texto(casa, 'Address') ?? '', codigoPostal: texto(casa, 'PostCode') ?? '', municipio: texto(casa, 'Town') ?? '', provincia: texto(casa, 'Province') ?? '' } : {}),
  }
  return {
    clase: 'factura', regimen: /inversi[oó]n del sujeto pasivo/i.test(todos(f, 'LegalLiterals/LegalReference').map((x) => x.content).join(' ')) ? 'inversion' : 'nacional',
    numero: serie && numero && !numero.startsWith(serie) ? `${serie}-${numero}` : numero, fecha: dia(texto(f, 'InvoiceIssueData/IssueDate')), vence: todos(f, 'PaymentDetails/Installment').map((x) => dia(texto(x, 'InstallmentDueDate'))).filter(Boolean).sort().at(-1) ?? null,
    total: dinero(texto(f, 'InvoiceTotals/InvoiceTotal')), lineas: lineasDe(grupos, dudas), retencionPct: retenido.length ? String(retenido[0]!.pct) : null, cuotaRetencion: retenido.reduce((s, x) => s + x.cuota, 0n),
    pagado: null, proveedor, comprador: texto(raiz, 'Parties/BuyerParty/TaxIdentification/TaxIdentificationNumber'),
  }
}
const paisDe = (nif: string) => { const p = nif.slice(0, 2).toUpperCase() === 'EL' ? 'GR' : nif.slice(0, 2).toUpperCase(); return p !== 'ES' && UNION_EUROPEA.has(p) ? p : 'ES' }

function deUbl(raiz: Nodo, dudas: Set<Duda>): ReturnType<typeof deFacturae> {
  const abono = raiz.name.endsWith('CreditNote'), signo = (x: bigint) => (abono ? -x : x), de = raiz.get(ruta('AccountingSupplierParty/Party')), casa = de?.get(ruta('PostalAddress'))
  if ((texto(raiz, 'DocumentCurrencyCode') ?? 'EUR') !== 'EUR') throw new NoSePuede(t('escaner.otraMoneda'))
  const categorias = new Set<string>()
  const grupos = todos(raiz, 'TaxTotal').slice(0, 1).flatMap((x) => todos(x, 'TaxSubtotal')).map((x): Grupo => {
    categorias.add(texto(x, 'TaxCategory/ID') ?? '')
    return { pct: Number(texto(x, 'TaxCategory/Percent') ?? 0), base: signo(dinero(texto(x, 'TaxableAmount'))), cuota: signo(dinero(texto(x, 'TaxAmount'))) }
  })
  const conIva = signo(dinero(texto(raiz, 'LegalMonetaryTotal/TaxInclusiveAmount'))), pagar = signo(dinero(texto(raiz, 'LegalMonetaryTotal/PayableAmount'))), base = grupos.reduce((s, g) => s + g.base, 0n)
  // La norma europea no tiene sitio para la retención: suele venir como parte ya pagada
  const aparte = signo(todos(raiz, 'WithholdingTaxTotal').reduce((s, x) => s + dinero(texto(x, 'TaxAmount')), 0n)), anticipo = signo(dinero(texto(raiz, 'LegalMonetaryTotal/PrepaidAmount'))), retenido = aparte || (retencionDe(base, anticipo) && anticipo ? anticipo : 0n)
  if (retenido) dudas.add('retencion')
  else if (conIva !== pagar) dudas.add('total')
  const regimen = categorias.has('K') ? 'intracomunitaria' as const : categorias.has('AE') ? 'inversion' as const : 'nacional' as const
  const nif = texto(de, 'PartyTaxScheme/CompanyID') ?? texto(de, 'PartyLegalEntity/CompanyID'), pais = texto(casa, 'Country/IdentificationCode')
  return {
    clase: 'factura', regimen, numero: texto(raiz, 'ID'), fecha: dia(texto(raiz, 'IssueDate')), vence: dia(texto(raiz, 'DueDate') ?? texto(raiz, 'PaymentMeans/PaymentDueDate')), total: conIva - retenido,
    // Con el IVA a cargo de quien compra, la factura no dice el porcentaje: se propone el general
    lineas: regimen === 'nacional' ? lineasDe(grupos, dudas) : [{ base, iva: 'iva21', cuota: 0n }], retencionPct: retenido ? retencionDe(base, retenido) : null, cuotaRetencion: retenido, pagado: null,
    proveedor: { nombre: texto(de, 'PartyLegalEntity/RegistrationName') ?? texto(de, 'PartyName/Name') ?? '', nif: nif && (pais && pais !== 'ES' ? normalizarNif(nif) : sinEs(nif)), pais: pais && pais in PAISES ? pais : nif ? paisDe(nif) : 'ES', direccion: texto(casa, 'StreetName') ?? '', codigoPostal: texto(casa, 'PostalZone') ?? '', municipio: texto(casa, 'CityName') ?? '', provincia: texto(casa, 'CountrySubentity') ?? '' },
    comprador: texto(raiz, 'AccountingCustomerParty/Party/PartyTaxScheme/CompanyID') ?? texto(raiz, 'AccountingCustomerParty/Party/PartyLegalEntity/CompanyID'),
  }
}

/** Lee una factura electrónica. Lo que no lo es, o está mal hecho, se dice. */
export async function leerXml(contenido: Buffer, nifEmpresa: string | null): Promise<Leido & { modo: ModoLectura }> {
  // Una factura no lleva declaraciones propias, que sirven para colar otros archivos o agotar la memoria
  if (/<!(?:DOCTYPE|ENTITY)/i.test(contenido.toString('latin1')) || contenido.includes(Buffer.from('<!DOCTYPE', 'utf16le'))) throw new NoSePuede(t('escaner.noEsFactura'))
  const { XmlDocument } = await import('libxml2-wasm')
  let doc
  try { doc = XmlDocument.fromBuffer(contenido) } catch { throw new NoSePuede(t('escaner.noEsFactura')) }
  try {
    const raiz = doc.root as unknown as Nodo, nombre = raiz.name.split(':').at(-1)!, modo = nombre === 'Facturae' ? 'facturae' as const : nombre === 'Invoice' || nombre === 'CreditNote' ? 'ubl' as const : null
    if (!modo) throw new NoSePuede(t('escaner.noEsFactura'))
    const dudas = new Set<Duda>(), { comprador, ...f } = (modo === 'facturae' ? deFacturae : deUbl)(raiz, dudas)
    if (!comprador || !nifEmpresa || sinEs(comprador) !== normalizarNif(nifEmpresa)) dudas.add('empresa')
    return { ...f, modo, conDatos: true, nifs: f.proveedor?.nif ? [f.proveedor.nif] : [], dudas: [...dudas] }
  } finally {
    doc.dispose()
  }
}
