import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bd, cerrarBd, type Contexto } from '@/db/conexion'
import { usuarios } from '@/db/esquema'
import { esquemaContacto } from '@/modulos/contactos/esquema'
import { crearContacto } from '@/modulos/contactos/servicio'
import { hoy } from '@/modulos/dinero/fechas'
import { crearEmpresa } from '@/modulos/empresas/servicio'
import { crearPropietario } from '@/modulos/usuarios/servicio'
import { esquemaBorrador, type EntradaBorrador } from '@/modulos/ventas/esquema'
import { crearRectificativa, emitirFactura, guardarBorrador, listarSeries, obtenerFactura } from '@/modulos/ventas/servicio'
import { admiteUbl, crearUbl } from '@/modulos/ventas/ubl'
import { validarUbl } from '@/modulos/ventas/validar-ubl'

let c: Contexto, series: Record<string, string>
const clientes: Record<string, string> = {}
type Linea = EntradaBorrador['lineas'][number]
const linea = (x: Partial<Linea> = {}): Linea => ({ productoId: null, tipo: 'servicio', concepto: 'Mantenimiento', cantidad: '1', precio: '100', descuento: '0', iva: 'iva21', ...x })
const comun = { fechaOperacion: null, descuento: '0', preciosConIva: false, retencion: null, formaPago: 'transferencia', plazos: [{ dias: 30, pct: '100' }], notas: '' } as const

async function factura(cliente: string, lineas: Linea[], mas: Partial<EntradaBorrador> = {}) {
  const id = await guardarBorrador(c, null, esquemaBorrador.parse({ ...comun, contactoId: clientes[cliente], serieId: series[mas.clase ?? 'factura'], fecha: hoy(), lineas, ...mas }))
  await emitirFactura(c, id)
  return (await obtenerFactura(c, id))!
}
const dato = (xml: string, nombre: string) => [...xml.matchAll(new RegExp(`<cbc:${nombre}(?: [^>]*)?>([^<]*)<`, 'g'))].map((x) => x[1])
/** Válida para el validador oficial y con el total que tiene la factura. */
async function comprobar(f: Awaited<ReturnType<typeof factura>>) {
  const xml = crearUbl(f)
  expect(await validarUbl(xml), xml).toEqual([])
  expect(dato(xml, 'PayableAmount')).toEqual([(Number(f.total) / 100).toFixed(2)])
  return xml
}

beforeAll(async () => {
  const [p] = await bd().select().from(usuarios).where(eq(usuarios.esPropietario, true))
  const usuarioId = p?.id ?? await crearPropietario({ nombre: 'Eva', email: 'eva@prueba.es', clave: 'una clave larga' })
  const empresaId = await crearEmpresa({ usuarioId, origen: 'web' }, { tipo: 'autonomo', razonSocial: 'Ana Ruiz & Hijos', nombreComercial: 'Taller <Ana>', nif: '12345678Z', direccion: 'Calle Mayor 1', codigoPostal: '28013', municipio: 'Madrid', provincia: 'Madrid', email: 'ana@prueba.es', telefono: '910000000' })
  c = { usuarioId, empresaId, origen: 'web' }
  series = Object.fromEntries((await listarSeries(c)).map((s) => [s.clase, s.id]))
  const crear = async (nombre: string, x: object) => { clientes[nombre] = await crearContacto(c, esquemaContacto.parse({ esCliente: 'on', tipo: 'empresa', razonSocial: nombre, direccion: 'Calle 2', codigoPostal: '28014', municipio: 'Madrid', provincia: 'Madrid', ...x })) }
  await crear('sociedad', { nif: 'B12345674' })
  await crear('recargo', { tipo: 'autonomo', nif: '12345678Z', recargo: 'on' })
  await crear('aleman', { pais: 'DE', nif: 'DE123456789', codigoPostal: '10115', municipio: 'Berlín', provincia: '' })
  await crear('mexicano', { pais: 'MX', nif: 'XAXX010101000', codigoPostal: '06000', municipio: 'Ciudad de México', provincia: '' })
})
afterAll(cerrarBd)

describe('factura electrónica europea', () => {
  it('una factura con varios IVA, descuentos, retención, suplido y plazos', async () => {
    const f = await factura('sociedad', [linea({ precio: '333.33', cantidad: '1.5', descuento: '7.5' }), linea({ iva: 'iva10', concepto: 'Comida & "bebida"\nDetalle <uno>' }), linea({ iva: 'iva0' }), linea({ iva: 'exenta20' }), linea({ tipo: 'suplido', concepto: 'Tasa del registro', precio: '40' })],
      { descuento: '3.33', retencion: 'irpf15', plazos: [{ dias: 0, pct: '50' }, { dias: 30, pct: '50' }], notas: 'Gracias', fechaOperacion: hoy() })
    const xml = await comprobar(f)
    expect(xml).toContain('artículo 78.Tres.3.º')
    expect(dato(xml, 'TaxInclusiveAmount')).toEqual([(Number(f.total + f.cuotaRetencion) / 100).toFixed(2)])
    expect(f.cuotaRetencion).toBeGreaterThan(0n)
  })

  it('precios con IVA incluido', async () => {
    await comprobar(await factura('sociedad', [linea({ precio: '9.99', cantidad: '7', descuento: '5' }), linea({ precio: '0.99', cantidad: '3' }), linea({ precio: '12.35', iva: 'iva10' })], { preciosConIva: true, descuento: '2' }))
  })

  it('recargo de equivalencia, con productos y servicios del mismo IVA', async () => {
    const xml = await comprobar(await factura('recargo', [linea({ tipo: 'producto', precio: '100' }), linea({ precio: '50' })]))
    expect(dato(xml, 'Percent')).toEqual(expect.arrayContaining(['26.2', '21']))
    expect(dato(xml, 'Note').join()).toContain('5,2 %')
  })

  it('clientes de fuera: entrega y servicio a la UE, exportación, servicio exterior e inversión', async () => {
    expect(dato(await comprobar(await factura('aleman', [linea({ tipo: 'producto', iva: 'ue_bienes' }), linea({ iva: 'ue_servicios' })])), 'TaxExemptionReasonCode')).toEqual(['VATEX-EU-IC', 'VATEX-EU-AE'])
    await comprobar(await factura('mexicano', [linea({ tipo: 'producto', iva: 'exportacion' })]))
    expect(await comprobar(await factura('mexicano', [linea({ iva: 'fuera_servicios' })]))).toContain('VATEX-EU-O')
    await comprobar(await factura('mexicano', [linea({ iva: 'fuera_servicios' }), linea()]))
    await comprobar(await factura('sociedad', [linea({ iva: 'inversion' })], { formaPago: 'efectivo', plazos: [{ dias: 0, pct: '100' }] }))
  })

  it('la rectificativa de una devolución y la de un descuento', async () => {
    for (const x of [{ motivo: 'devolucion', porcentaje: null }, { motivo: 'rappel', porcentaje: '10' }] as const) {
      const f = await factura('sociedad', [linea({ cantidad: '2', descuento: '10' }), linea({ iva: 'iva10', precio: '-5' })], { descuento: '5', retencion: 'irpf15' })
      await comprobar(f)
      const id = await crearRectificativa(c, f.id, x)
      await emitirFactura(c, id)
      const xml = await comprobar((await obtenerFactura(c, id))!)
      expect(dato(xml, 'InvoiceTypeCode')).toEqual(['384'])
      expect(xml).toContain(`<cac:InvoiceDocumentReference><cbc:ID>${f.codigo}</cbc:ID>`)
    }
  })

  it('importes al azar: siempre cuadra al céntimo', async () => {
    let semilla = 7
    const azar = (n: number) => (semilla = (semilla * 48271) % 2147483647) % n, cifra = (x: number) => x.toFixed(3).replace('.', ',')
    for (let i = 0; i < 12; i++) await comprobar(await factura(i % 2 ? 'recargo' : 'sociedad', Array.from({ length: 1 + azar(6) }, () => linea({ tipo: azar(2) ? 'producto' : 'servicio', cantidad: cifra(1 + azar(9000) / 1000), precio: cifra(1 + azar(99999) / 1000), descuento: String(azar(3) * 7.25), iva: ['iva21', 'iva10', 'iva4'][azar(3)]! })),
      { descuento: String(azar(2) * 4.15), preciosConIva: !!azar(2) }))
  })

  it('el validador rechaza una factura estropeada, y un tique no la admite', async () => {
    const f = await factura('sociedad', [linea()])
    expect((await validarUbl(crearUbl(f).replace(/(<cbc:PayableAmount[^>]*>)[^<]*/, '$19999.99'))).join()).toContain('BR-CO-16')
    expect(await validarUbl(crearUbl(f).replace(/<cbc:ID>F[^<]*<\/cbc:ID>/, ''))).not.toEqual([])
    expect(admiteUbl(f)).toBe(true)
    expect(admiteUbl(await factura('sociedad', [linea()], { clase: 'simplificada', formaPago: 'efectivo', plazos: [{ dias: 0, pct: '100' }] }))).toBe(false)
  })
})
