import { expect, test } from 'vitest'
import { apuntesExistencias, apuntesImpuesto, apuntesIva, apuntesRegularizar, calcularImpuesto, limiteBases, tiposIs } from '@/modulos/contabilidad/cierre-calculo'
import { ejemplo, minimoLegal, repartoPropuesto } from '@/modulos/contabilidad/memoria'
import { CONCEPTOS, conceptoGasto, conceptoIngreso, cuenta } from '@/modulos/libros/calculo'
import { conceptosLibro } from '@/textos/es.json'

type A = { cuenta: string; debe: bigint; haber: bigint }
const ver = (l: A[]) => l.map((a) => [a.cuenta, a.debe, a.haber]), cuadra = (l: A[]) => expect(l.reduce((n, a) => n + a.debe - a.haber, 0n)).toBe(0n)
const datos = { ajustes: 0n, bases: 0n, deducciones: 0n, pct: null }

test('IVA del trimestre: a pagar, a favor y restando lo que había a favor', () => {
  const s = (rep: bigint, sop: bigint) => [{ codigo: '47700000', saldo: -rep }, { codigo: '47200000', saldo: sop }], favor = (saldo: bigint) => ({ cuenta: '47000000', saldo })
  for (const [lista, v] of [[apuntesIva(s(300n, 100n), favor(0n), true, '47500000'), [['47700000', 300n, 0n], ['47200000', 0n, 100n], ['47500000', 0n, 200n]]], [apuntesIva(s(300n, 100n), favor(50n), true, '47500000'), [['47700000', 300n, 0n], ['47200000', 0n, 100n], ['47000000', 0n, 50n], ['47500000', 0n, 150n]]],
    [apuntesIva(s(300n, 100n), favor(500n), true, '47500000'), [['47700000', 300n, 0n], ['47200000', 0n, 100n], ['47000000', 0n, 200n]]], [apuntesIva(s(100n, 300n), favor(50n), true, '47500000'), [['47700000', 100n, 0n], ['47000000', 200n, 0n], ['47200000', 0n, 300n]]]] as const) { expect(ver(lista)).toEqual(v); cuadra(lista) }
  expect(apuntesIva([], favor(10n), true, '47500000')).toEqual([])
})
test('existencias y cierre de gastos e ingresos', () => {
  const e = apuntesExistencias([{ cuenta: '30000000', saldo: 100n, valor: 250n }, { cuenta: '31000000', saldo: 90n, valor: 40n }]); cuadra(e)
  expect(ver(e)).toEqual([['30000000', 150n, 0n], ['61000000', 0n, 150n], ['61100000', 50n, 0n], ['31000000', 0n, 50n]])
  const r = apuntesRegularizar([{ codigo: '70000000', saldo: -1000n }, { codigo: '60000000', saldo: 400n }, { codigo: '57200000', saldo: 9n }], '12900000'); cuadra(r)
  expect(ver(r)).toEqual([['70000000', 1000n, 0n], ['60000000', 0n, 400n], ['12900000', 0n, 600n]])
})
test('impuesto de sociedades: los dos tramos, el redondeo, las pérdidas y las deducciones', () => {
  expect([2025, 2026, 2027, 2030].map((a) => tiposIs('micro', a))).toEqual([['21', '22'], ['19', '21'], ['17', '20'], ['17', '20']])
  expect([2025, 2026, 2027, 2028, 2029].map((a) => tiposIs('reducida', a)![0])).toEqual(['24', '23', '22', '21', '20'])
  // 50.000 al 19 % y 10.000 al 21 %
  expect(calcularImpuesto(6_000_000n, 0n, { ...datos, regimen: 'micro' }, 2026).cuota).toBe('1160000')
  expect(calcularImpuesto(6_000_000n, 0n, { ...datos, regimen: 'general' }, 2026).cuota).toBe('1500000')
  expect(calcularImpuesto(333n, 0n, { ...datos, regimen: 'micro' }, 2026).cuota).toBe('63')
  expect(calcularImpuesto(-500n, 0n, { ...datos, regimen: 'micro' }, 2026)).toMatchObject({ base: '-500', cuota: '0' })
  expect(calcularImpuesto(1000n, 0n, { ...datos, deducciones: 900n, regimen: 'general' }, 2026).cuota).toBe('0')
  expect([limiteBases(50_000_000n, 'micro'), limiteBases(1_000_000_000n, 'reducida'), limiteBases(1_000_000_000n, 'nueva'), limiteBases(-5n, 'micro')]).toEqual([50_000_000n, 700_000_000n, 1_000_000_000n, 0n])
  const c = { gasto: '63000000', pagar: '47520000', devolver: '47090000' }
  for (const [cuota, ya, fin] of [[100n, 40n, ['47520000', 0n, 60n]], [100n, 140n, ['47090000', 40n, 0n]]] as const) { const l = apuntesImpuesto(cuota, [{ codigo: '47300000', saldo: ya }], c); cuadra(l); expect(ver(l)).toContainEqual(fin) }
})
test('reserva legal: el 10 % hasta llegar al 20 % del capital', () => {
  const b = { resultado: 100_000n, capital: 300_000n, reservaLegal: 0n, perdidasAnteriores: 0n }
  expect([minimoLegal(b), minimoLegal({ ...b, reservaLegal: 55_000n }), minimoLegal({ ...b, reservaLegal: 60_000n }), minimoLegal({ ...b, resultado: -1n }), minimoLegal({ ...b, resultado: 101n })]).toEqual([10_000n, 5_000n, 0n, 0n, 11n])
  expect(repartoPropuesto({ ...b, perdidasAnteriores: 30_000n })).toEqual({ legal: 10_000n, perdidas: 30_000n, dividendos: 0n, voluntarias: 60_000n })
  expect(repartoPropuesto({ ...b, perdidasAnteriores: 500_000n })).toEqual({ legal: 10_000n, perdidas: 90_000n, dividendos: 0n, voluntarias: 0n })
})
test('la memoria solo propone «no hay» si las cuentas lo confirman', () => {
  expect([ejemplo('n_intangible', ['21700000']), ejemplo('n_intangible', ['20600000']), ejemplo('n_divisa', ['76800000']), ejemplo('objeto', [])]).toEqual(['no', 'si', null, null])
})
test('conceptos de los libros', () => {
  expect(['60000000', '60700000', '62100000', '62300000', '62800000', '64000000', '64200000', '66200000', '68100000', '68000000', '21700000', '63000000', '63100000', '56500000'].map(conceptoGasto)).toEqual(['existencias', 'otrosConsumos', 'arrendamientos', 'profesionales', 'suministros', 'sueldos', 'seguridadSocial', 'financieros', 'amortizacionMaterial', 'amortizacionIntangible', 'bienInversion', 'noGasto', 'tributos', 'noGasto'])
  expect(['70000000', '74000000', '74600000', '75900000'].map(conceptoIngreso)).toEqual(['explotacion', 'subvenciones', 'subvencionesCapital', 'otrosIngresos'])
  expect(CONCEPTOS.filter((x) => !cuenta(x))).toEqual(['noIngreso', 'bienInversion', 'noGasto'])
  for (const x of CONCEPTOS) expect(conceptosLibro).toHaveProperty(x)
})
