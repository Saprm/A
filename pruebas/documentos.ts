import type { Browser } from '@playwright/test'
import PDFDocument from 'pdfkit'

// Diez documentos inventados como los que llegan a una empresa: PDF, escaneados, fotos malas y facturas electrónicas.

export const NOSOTROS = { nif: 'B12345674', nombre: 'Gastos Claros SL' }
export type Documento = { nombre: string; tipo: string; contenido: Buffer; espera: { proveedor: string; numero: string; fecha: string; total: string } }
export const MIME = { pdf: 'application/pdf', jpg: 'image/jpeg', xml: 'text/xml' }

type Factura = { emisor: string; nif: string; calle: string; numero: string; fecha: string; vence?: string; filas: [string, string, string, string][]; pie: [string, string][]; letra?: string; color?: string }
const factura = (f: Factura) => `<style>*{box-sizing:border-box}body{margin:0;padding:50px;width:794px;font:14px ${f.letra ?? 'Arial'},sans-serif;background:#fff;color:#111}header{display:flex;justify-content:space-between;border-bottom:3px solid ${f.color ?? '#246'};padding-bottom:16px}h1{margin:0 0 6px;font-size:22px;color:${f.color ?? '#246'}}table{width:100%;border-collapse:collapse;margin:26px 0}th{text-align:left;background:#eee}td,th{padding:7px;border-bottom:1px solid #ccc}td:nth-child(n+2),th:nth-child(n+2){text-align:right}dl{width:300px;margin:0 0 0 auto;display:grid;grid-template-columns:1fr auto;gap:7px}dd{margin:0;text-align:right}dt:last-of-type,dd:last-of-type{font-weight:bold;font-size:17px}</style>
<header><div><h1>${f.emisor}</h1>NIF: ${f.nif}<br>${f.calle}</div><div style="text-align:right"><b style="font-size:20px">FACTURA</b><br>Nº factura: ${f.numero}<br>Fecha: ${f.fecha}${f.vence ? `<br>Vencimiento: ${f.vence}` : ''}</div></header>
<p><b>Cliente</b><br>${NOSOTROS.nombre}<br>NIF: ${NOSOTROS.nif}<br>Calle Luna 4, 28004 Madrid</p>
<table><tr><th>Concepto</th><th>Cantidad</th><th>Precio</th><th>Importe</th></tr>${f.filas.map((x) => `<tr>${x.map((y) => `<td>${y}</td>`).join('')}</tr>`).join('')}</table>
<dl>${f.pie.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl><p style="margin-top:50px;font-size:11px;color:#555">Forma de pago: transferencia. Inscrita en el Registro Mercantil de Madrid, tomo 1234, folio 56.</p>`
const tique = (lineas: string[], ancho = 380) => `<style>body{margin:0;padding:26px 22px;width:${ancho}px;font:16px 'Courier New',monospace;background:#fbfaf6;color:#222;white-space:pre}</style>${lineas.join('\n')}`

const LUZ: Factura = { emisor: 'Energía del Centro SA', nif: 'A58818501', calle: 'Avenida de Europa 7, 28023 Madrid', numero: 'E26-004417', fecha: '28/12/2026', vence: '12/01/2027', filas: [['Energía consumida 812 kWh', '812', '0,1500', '121,80'], ['Potencia contratada', '30', '1,0400', '31,20']], pie: [['Base imponible', '153,00 €'], ['IVA 21 %', '32,13 €'], ['Total factura', '185,13 €']] }
const ABOGADA: Factura = { emisor: 'Ana Ruiz Gil', nif: '12345678Z', calle: 'Calle Serrano 10, 28001 Madrid', numero: '2026/041', fecha: '15 de diciembre de 2026', filas: [['Honorarios de asesoría', '1', '1.000,00', '1.000,00']], pie: [['Base imponible', '1.000,00 €'], ['IVA 21 %', '210,00 €'], ['Retención IRPF 15 %', '-150,00 €'], ['Total a pagar', '1.060,00 €']], letra: 'Georgia', color: '#722' }
const HOSTELERIA: Factura = { emisor: 'Distribuciones Norte SL', nif: 'B58818501', calle: 'Polígono Sur, nave 3, 28906 Getafe', numero: 'A-20991', fecha: '03-12-2026', vence: '02-01-2027', filas: [['Aceite de oliva 5 l', '4', '12,00', '48,00'], ['Servilletas', '10', '2,50', '25,00']], pie: [['Base al 10 %', '48,00'], ['IVA 10 %', '4,80'], ['Base al 21 %', '25,00'], ['IVA 21 %', '5,25'], ['TOTAL', '83,05 €']], color: '#163' }
const TALLER: Factura = { emisor: 'Talleres Ruiz SL', nif: 'B65410011', calle: 'Calle del Motor 9, 28021 Madrid', numero: 'T-889', fecha: '20/12/2026', filas: [['Cambio de aceite y filtros', '1', '86,00', '86,00'], ['Mano de obra', '1,5', '40,00', '60,00']], pie: [['Base imponible', '146,00 €'], ['IVA 21,00 %', '30,66 €'], ['TOTAL', '176,66 €']] }
const PAPELERIA: Factura = { emisor: 'Papelería Cervantes SL', nif: 'B83000018', calle: 'Calle Mayor 21, 28013 Madrid', numero: 'P/1203', fecha: '22/12/2026', filas: [['Papel A4 80 g', '10', '4,20', '42,00'], ['Tóner negro', '1', '58,00', '58,00']], pie: [['Base imponible', '100,00 €'], ['IVA 21 %', '21,00 €'], ['Total', '121,00 €']] }
const GASOLINA = ['   ESTACION DE SERVICIO EL CRUCE SL', '           NIF B65410029', '    Ctra. de Burgos km 14, Madrid', '', 'FACTURA SIMPLIFICADA', 'Nº: 0001-88231', 'FECHA 30/12/2026   HORA 08:12', '', 'GASOLEO A', ' 35,211 L x 1,420 EUR/L      50,00', '', 'TOTAL                    50,00 EUR', '', 'BASE 41,32   IVA 21%    8,68', '', 'TARJETA VISA ************1234', '   Gracias por su visita']
const COMIDA = ['          BAR CASA PEPE', '   Jose Gil Ruiz  NIF 00000014Z', '     C/ Mayor 3, 28013 Madrid', '', 'FACTURA SIMPLIFICADA', 'Ticket: T-004512', '29/12/2026   14:35   Mesa 4', '', '2 MENU DEL DIA              25,00', '1 CAFE SOLO                  1,40', '--------------------------------', 'TOTAL                       26,40', 'IVA 10% INCLUIDO', '', 'EFECTIVO                    30,00', 'CAMBIO                       3,60']
const PARKING = ['       APARCAMIENTOS PLAZA SA', '          CIF: A65410029', '', 'FACTURA SIMPLIFICADA 77-10234', 'Entrada 18/12/2026 09:02', 'Salida  18/12/2026 11:40', 'Fecha:  18/12/2026', '', 'Base imponible               7,44', 'IVA 21%                      1,56', 'TOTAL EUR                    9,00', '', 'Pago con tarjeta']

const ubl = `<?xml version="1.0" encoding="UTF-8"?><Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"><cbc:ID>WEB-5521</cbc:ID><cbc:IssueDate>2026-12-10</cbc:IssueDate><cbc:DueDate>2027-01-09</cbc:DueDate><cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode><cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>
<cac:AccountingSupplierParty><cac:Party><cac:PostalAddress><cbc:StreetName>Calle Red 8</cbc:StreetName><cbc:CityName>Madrid</cbc:CityName><cbc:PostalZone>28010</cbc:PostalZone><cac:Country><cbc:IdentificationCode>ES</cbc:IdentificationCode></cac:Country></cac:PostalAddress><cac:PartyTaxScheme><cbc:CompanyID>ESB65410037</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme><cac:PartyLegalEntity><cbc:RegistrationName>Alojamiento Web SL</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingSupplierParty>
<cac:AccountingCustomerParty><cac:Party><cac:PartyTaxScheme><cbc:CompanyID>ES${NOSOTROS.nif}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme><cac:PartyLegalEntity><cbc:RegistrationName>${NOSOTROS.nombre}</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingCustomerParty>
<cac:TaxTotal><cbc:TaxAmount currencyID="EUR">12.60</cbc:TaxAmount><cac:TaxSubtotal><cbc:TaxableAmount currencyID="EUR">60.00</cbc:TaxableAmount><cbc:TaxAmount currencyID="EUR">12.60</cbc:TaxAmount><cac:TaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>21</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal></cac:TaxTotal>
<cac:LegalMonetaryTotal><cbc:TaxExclusiveAmount currencyID="EUR">60.00</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount currencyID="EUR">72.60</cbc:TaxInclusiveAmount><cbc:PayableAmount currencyID="EUR">72.60</cbc:PayableAmount></cac:LegalMonetaryTotal><cac:InvoiceLine><cbc:ID>1</cbc:ID><cbc:InvoicedQuantity unitCode="C62">1</cbc:InvoicedQuantity><cbc:LineExtensionAmount currencyID="EUR">60.00</cbc:LineExtensionAmount><cac:Item><cbc:Name>Alojamiento web</cbc:Name></cac:Item></cac:InvoiceLine></Invoice>`
const facturae = `<?xml version="1.0" encoding="UTF-8"?><fe:Facturae xmlns:fe="http://www.facturae.es/Facturae/2014/v3.2.1/Facturae"><FileHeader><SchemaVersion>3.2.1</SchemaVersion><Modality>I</Modality></FileHeader><Parties><SellerParty><TaxIdentification><PersonTypeCode>J</PersonTypeCode><ResidenceTypeCode>R</ResidenceTypeCode><TaxIdentificationNumber>ESB65410045</TaxIdentificationNumber></TaxIdentification><LegalEntity><CorporateName>Limpiezas Brillo SL</CorporateName><AddressInSpain><Address>Calle Agua 2</Address><PostCode>28015</PostCode><Town>Madrid</Town><Province>Madrid</Province><CountryCode>ESP</CountryCode></AddressInSpain></LegalEntity></SellerParty><BuyerParty><TaxIdentification><PersonTypeCode>J</PersonTypeCode><ResidenceTypeCode>R</ResidenceTypeCode><TaxIdentificationNumber>${NOSOTROS.nif}</TaxIdentificationNumber></TaxIdentification></BuyerParty></Parties>
<Invoices><Invoice><InvoiceHeader><InvoiceNumber>310</InvoiceNumber><InvoiceSeriesCode>L</InvoiceSeriesCode><InvoiceDocumentType>FC</InvoiceDocumentType><InvoiceClass>OO</InvoiceClass></InvoiceHeader><InvoiceIssueData><IssueDate>2026-12-31</IssueDate><InvoiceCurrencyCode>EUR</InvoiceCurrencyCode></InvoiceIssueData><TaxesOutputs><Tax><TaxTypeCode>01</TaxTypeCode><TaxRate>21.00</TaxRate><TaxableBase><TotalAmount>200.00</TotalAmount></TaxableBase><TaxAmount><TotalAmount>42.00</TotalAmount></TaxAmount></Tax></TaxesOutputs><InvoiceTotals><InvoiceTotal>242.00</InvoiceTotal></InvoiceTotals></Invoice></Invoices></fe:Facturae>`

/** Una foto hecha con prisa: torcida, con sombra, con grano y sobre una mesa. */
async function fotografiar(b: Browser, html: string, { giro = 0, sombra = 0, grano = 0, calidad = 75, mesa = true, escala = 2 }: { giro?: number; sombra?: number; grano?: number; calidad?: number; mesa?: boolean; escala?: number }, ancho: number) {
  const p = await b.newPage({ deviceScaleFactor: escala, viewport: { width: ancho, height: 600 } })
  try {
    await p.setContent(html)
    const papel = (await p.locator('body').screenshot({ type: 'png' })).toString('base64')
    await p.setContent(`<style>body{margin:0}div{position:relative;display:inline-block;padding:${mesa ? 45 : 0}px;background:${mesa ? '#6b5440' : '#fff'};overflow:hidden}img{display:block;width:${ancho}px;transform:rotate(${giro}deg)}i,svg{position:absolute;inset:0;width:100%;height:100%}i{background:linear-gradient(115deg,rgba(0,0,0,${sombra}),transparent 70%)}</style><div><img src="data:image/png;base64,${papel}"><i></i>${grano ? `<svg style="opacity:${grano}"><filter id="g"><feTurbulence baseFrequency=".9" numOctaves="2"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#g)"/></svg>` : ''}</div>`)
    await p.locator('img').evaluate((i: HTMLImageElement) => i.decode())
    return await p.locator('div').screenshot({ type: 'jpeg', quality: calidad })
  } finally { await p.close() }
}
async function pdf(b: Browser, html: string) {
  const p = await b.newPage()
  try { await p.setContent(html); return Buffer.from(await p.pdf({ format: 'A4', printBackground: true })) } finally { await p.close() }
}
/** Como lo deja un escáner de oficina: una imagen dentro de un PDF, sin nada de texto. */
const escanear = (imagen: Buffer) => new Promise<Buffer>((bien) => {
  const d = new PDFDocument({ size: 'A4', margin: 0 }), trozos: Buffer[] = []
  d.on('data', (x: Buffer) => trozos.push(x)).on('end', () => bien(Buffer.concat(trozos)))
  d.image(imagen, 0, 0, { fit: [595, 842] }).end()
})

export async function documentos(b: Browser): Promise<Documento[]> {
  const sale = (nombre: string, contenido: Buffer, proveedor: string, numero: string, fecha: string, total: string): Documento => ({ nombre, tipo: MIME[nombre.split('.').at(-1) as 'pdf'], contenido, espera: { proveedor, numero, fecha, total } })
  return [
    sale('luz.pdf', await pdf(b, factura(LUZ)), 'Energía del Centro SA', 'E26-004417', '2026-12-28', '185,13'),
    sale('abogada.pdf', await pdf(b, factura(ABOGADA)), 'Ana Ruiz Gil', '2026/041', '2026-12-15', '1060,00'),
    sale('hosteleria-escaneada.pdf', await escanear(await fotografiar(b, factura(HOSTELERIA), { giro: 0.6, mesa: false, calidad: 80 }, 794)), 'Distribuciones Norte SL', 'A-20991', '2026-12-03', '83,05'),
    sale('taller.jpg', await fotografiar(b, factura(TALLER), { giro: -1.5, sombra: 0.35, grano: 0.08 }, 794), 'Talleres Ruiz SL', 'T-889', '2026-12-20', '176,66'),
    sale('papeleria.jpg', await fotografiar(b, factura(PAPELERIA), { giro: 2, sombra: 0.5, calidad: 60 }, 794), 'Papelería Cervantes SL', 'P/1203', '2026-12-22', '121,00'),
    sale('gasolina.jpg', await fotografiar(b, tique(GASOLINA, 400), { giro: 2.5, sombra: 0.3, grano: 0.1 }, 400), 'ESTACION DE SERVICIO EL CRUCE SL', '0001-88231', '2026-12-30', '50,00'),
    sale('comida.jpg', await fotografiar(b, tique(COMIDA), { giro: -3, sombra: 0.45 }, 400), 'Jose Gil Ruiz', 'T-004512', '2026-12-29', '26,40'),
    sale('aparcamiento.jpg', await fotografiar(b, tique(PARKING), { giro: 1, grano: 0.15, calidad: 55, escala: 1.6 }, 400), 'APARCAMIENTOS PLAZA SA', '77-10234', '2026-12-18', '9,00'),
    sale('alojamiento-web.xml', Buffer.from(ubl), 'Alojamiento Web SL', 'WEB-5521', '2026-12-10', '72,60'),
    sale('limpieza-facturae.xml', Buffer.from(facturae), 'Limpiezas Brillo SL', 'L-310', '2026-12-31', '242,00'),
  ]
}
