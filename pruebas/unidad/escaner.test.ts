import { describe, expect, it } from 'vitest'
import { leerTexto } from '@/modulos/escaner/lector'
import { leerXml } from '@/modulos/escaner/xml'
import { adivinarCuenta } from '@/modulos/compras/cuentas'

const NOSOTROS = { nif: 'B12345674', nombre: 'Gastos Claros SL' }
const leer = (texto: string, confianza = 100) => leerTexto(texto.trim().split('\n').map((t) => ({ texto: t, confianza })), NOSOTROS)

describe('leer una factura', () => {
  it('con sus columnas, retención y los datos de las dos partes', () => {
    const r = leer(`
Ana Ruiz Abogada                                  FACTURA
NIF 12345678Z                                     Nº factura: 2026/041
Calle Serrano 10, 28001 Madrid                    Fecha: 15/12/2026
                                                  Vencimiento: 14/01/2027
Cliente: Gastos Claros SL   NIF: B-12345674
Concepto                       Cantidad    Precio      Importe
Honorarios diciembre               1      1.000,00    1.000,00
Base imponible                                        1.000,00 €
IVA 21 %                                                210,00 €
Retención IRPF 15 %                                    -150,00 €
TOTAL FACTURA                                         1.060,00 €`)
    expect(r).toMatchObject({ clase: 'factura', numero: '2026/041', fecha: '2026-12-15', vence: '2027-01-14', total: 106000n, lineas: [{ base: 100000n, iva: 'iva21', cuota: 21000n }], retencionPct: '15', cuotaRetencion: 15000n, conDatos: true, nifs: ['12345678Z'], dudas: [] })
    expect(r.proveedor).toMatchObject({ nombre: 'Ana Ruiz Abogada', nif: '12345678Z' })
  })

  it('con dos tipos de IVA y la cabecera encima de los valores', () => {
    const r = leer(`
DISTRIBUCIONES NORTE, S.L.
CIF: B58818501
Factura nº   Fecha        Vencimiento
A-20991      03-11-26     03-12-26
Gastos Claros SL  B12345674
Aceite 5 l         4    12,00     48,00
Servilletas       10     2,50     25,00
Base          % IVA     Cuota
48,00         10,00 %   4,80
25,00         21,00 %   5,25
Total a pagar: 83,05 EUR`)
    expect(r).toMatchObject({ numero: 'A-20991', fecha: '2026-11-03', vence: '2026-12-03', total: 8305n, lineas: [{ base: 2500n, iva: 'iva21', cuota: 525n }, { base: 4800n, iva: 'iva10', cuota: 480n }], proveedor: { nombre: 'DISTRIBUCIONES NORTE, S.L.', nif: 'B58818501' }, dudas: [] })
  })

  it('exenta, abono, otra empresa y otro país', () => {
    expect(leer('Clínica Salud SA A58818501\nFactura F-88 de 5 de diciembre de 2026\nGastos Claros SL B12345674\nRevisión médica 60,00\nOperación exenta de IVA (art. 20)\nTotal 60,00 €')).toMatchObject({ total: 6000n, lineas: [{ base: 6000n, iva: 'exenta20', cuota: 0n }], fecha: '2026-12-05', numero: 'F-88' })
    expect(leer('Papeles SL CIF B58818501\nFactura rectificativa nº R-4 Fecha 20/12/2026\nGastos Claros SL B12345674\nBase imponible -100,00\nIVA 21% -21,00\nTOTAL -121,00')).toMatchObject({ total: -12100n, lineas: [{ base: -10000n, cuota: -2100n }], numero: 'R-4' })
    expect(leer('Papeles SL CIF B58818501\nFactura 77 Fecha 20/12/2026\nCliente: Otra Cosa SL B65410011\nBase 100,00 IVA 21% 21,00\nTOTAL 121,00').dudas).toEqual(expect.arrayContaining(['empresa', 'proveedor']))
    const de = leer('Maschinen GmbH\nUSt-IdNr. DE123456789\nRechnung Nr. 2026-771\nDatum 12.12.2026\nGastos Claros SL ESB12345674\nReverse charge\nGesamtbetrag 1.200,00 €')
    expect(de).toMatchObject({ regimen: 'intracomunitaria', total: 120000n, numero: '2026-771', fecha: '2026-12-12', proveedor: { nombre: 'Maschinen GmbH', nif: 'DE123456789', pais: 'DE' } })
  })

  it('lo que se ha leído mal o no cuadra, lo marca', () => {
    const r = leer('Papeles SL CIF B58818501\nFactura 77 Fecha 20/12/2026\nGastos Claros SL B12345674\nBase 1OO,00 IVA 21% 27,00\nTOTAL 121,00', 60)
    expect(r.total).toBe(12100n)
    expect(r.dudas).toEqual(expect.arrayContaining(['total', 'lineas', 'fecha', 'numero', 'proveedor']))
    expect(leer('hola\nadiós')).toMatchObject({ total: 0n, lineas: [], numero: null, fecha: null, dudas: expect.arrayContaining(['total', 'fecha', 'proveedor']) })
  })
})

describe('leer un tique', () => {
  it('con el IVA incluido y pagado en efectivo', () => {
    const r = leer(`
BAR CASA PEPE
Jose Gil Ruiz  NIF 12345678Z
C/ Mayor 3  28013 Madrid  Tel. 912345678
FACTURA SIMPLIFICADA
Nº: T-004512     02/01/2026 14:35
2 MENU DEL DIA     12,50    25,00
1 CAFE              1,40     1,40
TOTAL                       26,40 €
IVA 10% INCLUIDO
EFECTIVO                    30,00
CAMBIO                       3,60`)
    expect(r).toMatchObject({ clase: 'tique', numero: 'T-004512', fecha: '2026-01-02', vence: null, total: 2640n, lineas: [{ base: 2400n, iva: 'iva10', cuota: 240n }], conDatos: false, pagado: 'caja', nifs: ['12345678Z'], dudas: [] })
    expect(r.proveedor!.nombre).toBe('Jose Gil Ruiz')
  })

  it('gasolina con tarjeta y desglose', () => {
    const r = leer(`
ESTACION DE SERVICIO EL CRUCE S.L.
B65410011
FACTURA SIMPLIFICADA 0001-88231
FECHA 30/12/26 HORA 08:12
GASOLEO A   35,211 L x 1,420
TOTAL: 50,00 EUR
BASE 41,32  IVA 21,00% 8,68
VISA CONTACTLESS`)
    expect(r).toMatchObject({ numero: '0001-88231', fecha: '2026-12-30', total: 5000n, lineas: [{ base: 4132n, iva: 'iva21', cuota: 868n }], pagado: 'banco', dudas: [] })
  })

  it('corrige un NIF mal leído solo si cuadra su control', () => {
    expect(leer('Bar Pepe\nJose Gil  NIF 000000147\nN9: 0042-7\nTOTAL 26,40\nIVA 10%')).toMatchObject({ nifs: ['00000014Z'], numero: '0042-7' })
    expect(leer('Talleres Ruiz SL\nNIF 865410O11\nTOTAL 26,40\nIVA 10%').nifs).toEqual(['B65410011'])
    expect(leer('Talleres Ruiz SL\nNIF 865410012\nTOTAL 26,40\nIVA 10%').nifs).toEqual([])
  })

  it('adivina de qué es', () => {
    expect(['Gasoleo A 35 l', 'Alquiler local diciembre', 'Menú del día', 'Honorarios profesionales', 'Teléfono 91 234 56 78 www.tienda.es'].map(adivinarCuenta)).toEqual(['628', '621', '629', '623', null])
  })
})

const facturae = (mas = '', factura = 1) => `<?xml version="1.0" encoding="UTF-8"?><fe:Facturae xmlns:fe="http://www.facturae.es/Facturae/2014/v3.2.1/Facturae"><FileHeader><SchemaVersion>3.2.1</SchemaVersion></FileHeader>
<Parties><SellerParty><TaxIdentification><PersonTypeCode>F</PersonTypeCode><ResidenceTypeCode>R</ResidenceTypeCode><TaxIdentificationNumber>ES12345678Z</TaxIdentificationNumber></TaxIdentification><Individual><Name>Ana</Name><FirstSurname>Ruiz</FirstSurname><AddressInSpain><Address>Calle Serrano 10</Address><PostCode>28001</PostCode><Town>Madrid</Town><Province>Madrid</Province><CountryCode>ESP</CountryCode></AddressInSpain></Individual></SellerParty>
<BuyerParty><TaxIdentification><TaxIdentificationNumber>B12345674</TaxIdentificationNumber></TaxIdentification></BuyerParty></Parties><Invoices>${`<Invoice><InvoiceHeader><InvoiceNumber>41</InvoiceNumber><InvoiceSeriesCode>A</InvoiceSeriesCode></InvoiceHeader><InvoiceIssueData><IssueDate>2026-12-15</IssueDate></InvoiceIssueData>
<TaxesOutputs><Tax><TaxTypeCode>01</TaxTypeCode><TaxRate>21.00</TaxRate><TaxableBase><TotalAmount>1000.00</TotalAmount></TaxableBase><TaxAmount><TotalAmount>210.00</TotalAmount></TaxAmount>${mas}</Tax></TaxesOutputs>
<TaxesWithheld><Tax><TaxTypeCode>04</TaxTypeCode><TaxRate>15.00</TaxRate><TaxableBase><TotalAmount>1000.00</TotalAmount></TaxableBase><TaxAmount><TotalAmount>150.00</TotalAmount></TaxAmount></Tax></TaxesWithheld>
<InvoiceTotals><InvoiceTotal>1060.00</InvoiceTotal></InvoiceTotals><PaymentDetails><Installment><InstallmentDueDate>2027-01-14</InstallmentDueDate></Installment></PaymentDetails></Invoice>`.repeat(factura)}</Invoices></fe:Facturae>`

describe('facturas electrónicas', () => {
  it('Facturae', async () => {
    expect(await leerXml(Buffer.from(facturae()), 'B12345674')).toMatchObject({ modo: 'facturae', numero: 'A-41', fecha: '2026-12-15', vence: '2027-01-14', total: 106000n, lineas: [{ base: 100000n, iva: 'iva21', cuota: 21000n }], retencionPct: '15', cuotaRetencion: 15000n, nifs: ['12345678Z'], proveedor: { nombre: 'Ana Ruiz', municipio: 'Madrid' }, dudas: [] })
    expect((await leerXml(Buffer.from(facturae()), 'B58818501')).dudas).toEqual(['empresa'])
    await expect(leerXml(Buffer.from(facturae('', 2)), null)).rejects.toThrow('2 facturas juntas')
  })

  it('lo que no es una factura, o trae trampas, se rechaza', async () => {
    for (const x of ['<html><body>hola</body></html>', '<a>', '<!DOCTYPE x [<!ENTITY a SYSTEM "file:///etc/passwd">]><Invoice>&a;</Invoice>', facturae().replace('<fe:Facturae', '<!DOCTYPE fe><fe:Facturae')]) await expect(leerXml(Buffer.from(x), null), x.slice(0, 20)).rejects.toThrow('no es una factura')
  })
})
