import { describe, expect, it } from 'vitest'
import { asientoCobro, asientoFactura, cuadra, subcuenta } from '@/modulos/contabilidad/calculo'
import { aCentimos, euros, leerNumero, numero, repartir, sumar } from '@/modulos/dinero/calculo'
import { esFecha, hoy, mesAnterior, sumarDias } from '@/modulos/dinero/fechas'
import { huellaAlta, importeRegistro, momentoConHuso } from '@/modulos/facturacion/calculo'
import { calcular, calcularVencimientos, importeLinea, pendientes, resumenDescuentos, situacion, type LineaCalculo } from '@/modulos/ventas/calculo'
import { filasDescuentos } from '@/modulos/ventas/textos'

const l = (cantidad: string, precio: string, ivaPct: string, descuento = '0', tipo: 'producto' | 'servicio' = 'servicio'): LineaCalculo => ({ cantidad, precio, descuento, iva: `iva${ivaPct}`, ivaPct, tipo })
const cuentas = { cliente: '430', retenciones: '473', ventas: '700', servicios: '705', iva: '477' }

describe('dinero', () => {
  it('redondea la mitad hacia fuera del cero', () => {
    expect([aCentimos('1.005'), aCentimos('-1.005'), aCentimos('2.675'), aCentimos('0.004')]).toEqual([101n, -101n, 268n, 0n])
  })
  it('lee lo que escribe una persona', () => {
    const casos: [string, string | undefined][] = [['1.234,56', '1234.56'], ['1234,5', '1234.5'], ['19.99', '19.99'], ['1.234', '1234'], ['-3', '-3'], ['12 €', '12'], ['', undefined], ['abc', undefined], ['1,2,3', undefined], ['1.2.3', undefined]]
    for (const [t, n] of casos) expect(leerNumero(t)?.toString(), t).toBe(n)
  })
  it('escribe en formato español', () => {
    expect([euros(123456789n), euros(-5n), numero('1234.5'), numero('2', 2)]).toEqual(['1.234.567,89 €', '-0,05 €', '1.234,5', '2,00'])
  })
  it('reparte sin perder céntimos, y el que sobra va a la parte mayor', () => {
    expect(repartir(100n, [1n, 1n, 1n])).toEqual([34n, 33n, 33n])
    expect(repartir(10n, [10n, 80n, 10n])).toEqual([1n, 8n, 1n])
  })
  it('fechas de calendario', () => {
    expect([sumarDias('2026-12-31', 1), sumarDias('2028-02-28', 1), mesAnterior('2027-01-15'), hoy(new Date('2026-12-31T23:30:00Z'))]).toEqual(['2027-01-01', '2028-02-29', '2026-12-01', '2027-01-01'])
    expect([esFecha('2027-02-29'), esFecha('2028-02-29'), esFecha('hola')]).toEqual([false, true, false])
  })
})

describe('factura', () => {
  it('ejemplo obligatorio de la especificación: 75,31 €', () => {
    const r = calcular([l('3', '19.99', '21', '10'), l('2', '4.55', '10')])
    expect(r.importes).toEqual([5397n, 910n])
    expect(r.grupos.map((g) => g.cuota)).toEqual([1133n, 91n])
    expect(r.total).toBe(7531n)
  })
  it('servicios de 1.000 €, IVA 21 %, retención 15 %, y su asiento', () => {
    const r = calcular([l('1', '1000', '21')], { retencionPct: '15' })
    expect(asientoFactura(r, cuentas)).toEqual([
      { cuenta: '430', debe: 106000n, haber: 0n }, { cuenta: '473', debe: 15000n, haber: 0n },
      { cuenta: '705', debe: 0n, haber: 100000n }, { cuenta: '477', debe: 0n, haber: 21000n },
    ])
  })
  it('el IVA se calcula sobre la suma de bases, no línea a línea', () => {
    // Línea a línea serían 3 × 0,02 = 0,06
    expect(calcular([l('1', '0.07', '21'), l('1', '0.07', '21'), l('1', '0.07', '21')]).cuotaIva).toBe(4n)
  })
  it('descuento global repartido por tipos de IVA', () => {
    const r = calcular([l('1', '100', '21'), l('1', '50', '10')], { descuento: '10' })
    expect(r.grupos.map((g) => g.base)).toEqual([9000n, 4500n])
    expect(r.descuento).toBe(1500n)
  })
  it('el resumen junta los descuentos de las líneas por tipo y separa el de toda la factura', () => {
    const lineas = [['100', '1', '3', 'comercial'], ['1', '50', '10', 'rappel'], ['1', '10', '10', 'comercial'], ['1', '20', '0', null]] as const
    const d = lineas.map(([cantidad, precio, descuento, tipoDescuento]) => ({ cantidad, precio, descuento, tipoDescuento, importe: importeLinea({ cantidad, precio, descuento }) }))
    const r = resumenDescuentos(d, { pct: '2', tipo: 'pronto_pago', importe: 342n })
    expect(r).toEqual({ suma: 18000n, filas: [{ tipo: 'comercial', importe: 400n }, { tipo: 'rappel', importe: 500n }, { tipo: 'pronto_pago', pct: '2', importe: 342n }] })
    expect(filasDescuentos(r)[3]).toEqual(['Descuento por pronto pago del 2 %', -342n])
    expect(filasDescuentos(resumenDescuentos([d[3]!], { pct: '0', tipo: null, importe: 0n }))).toEqual([])
  })
  it('con precios que llevan IVA, el total es el mostrado', () => {
    const r = calcular([l('1', '10', '21'), l('1', '9.99', '10')], { preciosConIva: true })
    expect(r.total).toBe(1999n)
    expect(r.grupos[0]).toMatchObject({ base: 826n, cuota: 174n })
  })
  it('vencimientos y cobros', () => {
    const v = calcularVencimientos('2026-12-31', 10000n, [{ dias: 30, pct: '33.33' }, { dias: 60, pct: '33.33' }, { dias: 90, pct: '33.34' }])
    expect(v).toEqual([{ fecha: '2027-01-30', importe: 3333n }, { fecha: '2027-03-01', importe: 3333n }, { fecha: '2027-03-31', importe: 3334n }])
    expect(pendientes(v, 5000n).map((x) => x.pendiente)).toEqual([0n, 1666n, 3334n])
    const s = (cobrado: bigint, vence: string | null) => situacion({ estado: 'emitida', total: 100n, cobrado, vence }, '2027-01-10')
    expect([s(0n, '2027-01-10'), s(0n, '2027-01-09'), s(1n, '2027-02-01'), s(100n, null)]).toEqual(['pendiente', 'vencida', 'parcial', 'cobrada'])
  })
  it('500 facturas al azar: el asiento cuadra y nada se pierde', () => {
    // Azar con semilla: si falla, falla siempre igual
    let s = 20261231
    const azar = (n: number) => { s = (s * 48271) % 2147483647; return s % n }
    for (let i = 0; i < 500; i++) {
      const lineas = Array.from({ length: 1 + azar(8) }, () => l(String(azar(50000) / 1000 + 0.001), String(azar(9_000_000) / 10_000), ['21', '10', '4', '0'][azar(4)]!, String(azar(3) ? 0 : azar(101)), azar(2) ? 'producto' : 'servicio'))
      const preciosConIva = azar(2) === 0
      const r = calcular(lineas, { descuento: String(azar(2) ? 0 : azar(6000) / 100), retencionPct: ['0', '7', '15'][azar(3)], preciosConIva })
      expect(sumar(r.grupos.map((g) => g.base + g.cuota)) - r.cuotaRetencion).toBe(r.total)
      for (const g of r.grupos) expect(g.ingresos.producto + g.ingresos.servicio).toBe(g.base)
      if (preciosConIva) expect(r.base + r.cuotaIva).toBe(r.bruto - r.descuento)
      const a = asientoFactura(r, cuentas)
      expect(cuadra(a), JSON.stringify(lineas)).toBe(true)
      expect(a.every((x) => x.debe >= 0n && x.haber >= 0n && x.debe * x.haber === 0n)).toBe(true)
      expect(sumar(calcularVencimientos('2027-01-01', r.total, [{ dias: 0, pct: '12.5' }, { dias: 30, pct: '87.5' }]).map((v) => v.importe))).toBe(r.total)
    }
  })
  it('subcuentas y cobro', () => {
    expect([subcuenta('430', 8, 1), subcuenta('4751', 8), subcuenta('430', 10, 27)]).toEqual(['43000001', '47510000', '4300000027'])
    expect(() => subcuenta('430', 6, 1000)).toThrow()
    expect(asientoCobro(500n, { tesoreria: '572', cliente: '430' })).toEqual([{ cuenta: '572', debe: 500n, haber: 0n }, { cuenta: '430', debe: 0n, haber: 500n }])
  })
})

describe('registros de facturación', () => {
  it('coincide con el ejemplo oficial de la AEAT', () => {
    const d = { IDEmisorFactura: '89890001K', NumSerieFactura: '12345678/G33', FechaExpedicionFactura: '01-01-2024', TipoFactura: 'F1', CuotaTotal: '12.35', ImporteTotal: '123.45', FechaHoraHusoGenRegistro: '2024-01-01T19:20:30+01:00' }
    expect(huellaAlta(d, '')).toBe('3C464DAF61ACB827C65FDA19F352A4E3BDC2C640E9E9FC4CC058073F38F12F60')
  })
  it('importes y hora con huso', () => {
    expect([importeRegistro(5n), importeRegistro(-12345n), importeRegistro(100000n)]).toEqual(['0.05', '-123.45', '1000.00'])
    expect([momentoConHuso(new Date('2026-12-31T23:05:09.700Z')), momentoConHuso(new Date('2026-07-01T10:00:00Z'))]).toEqual(['2027-01-01T00:05:09+01:00', '2026-07-01T12:00:00+02:00'])
  })
})
