import { expect, test } from 'vitest'
import { ajustarCuenta, leerSaldos } from '@/modulos/contabilidad/pegar'

const oficiales = new Set(['100', '120', '213', '430', '475', '4751', '520', '5201', '570', '572', '400'])
const ver = (texto: string) => leerSaldos(texto, 8, oficiales).filas.map((x) => [x.cuenta, x.nombre, x.debe, x.haber])

test('cuentas de otra longitud', () => {
  const casos: [string, string | null][] = [['57200000', '57200000'], ['572', '57200000'], ['430.1', '43000001'], ['4300001', '43000001'], ['4300000012', '43000012'], ['4300001000', '43001000'], ['5720000000', '57200000'], ['4751', '47510000'], ['4751000000', '47510000'], ['4300012345678', null], ['999', null], ['57', null]]
  for (const [de, a] of casos) expect(ajustarCuenta(de, 8, oficiales), de).toBe(a)
})
test('pegado desde Excel, desde CSV y desde un balance impreso', () => {
  expect(ver('Cuenta\tNombre\tDebe\tHaber\n57200000\tBancos\t1.234,56\t\n10000000\tCapital\t\t1.000,00')).toEqual([['10000000', 'Capital', 0n, 100000n], ['57200000', 'Bancos', 123456n, 0n]])
  expect(ver('57200000;"Bancos";1000,50;0\n43000001;Bar;-20;')).toEqual([['43000001', 'Bar', 0n, 2000n], ['57200000', 'Bancos', 100050n, 0n]])
  expect(ver('572 Bancos e instituciones   1.000,00\n100 Capital social   -1.000,00')).toEqual([['10000000', 'Capital social', 0n, 100000n], ['57200000', 'Bancos e instituciones', 100000n, 0n]])
  expect(ver('570\tCaja\t10,00 D\n520\tDeudas\t5,00 H')).toEqual([['52000000', 'Deudas', 0n, 500n], ['57000000', 'Caja', 1000n, 0n]])
})
test('de un balance de sumas y saldos toma los saldos y no cuenta los totales de grupo', () => {
  const r = leerSaldos('430\tClientes\t500\t200\t300\t\n43000001\tBar\t300\t200\t100\t\n43000002\tHotel\t200\t0\t200\t\nTOTAL\t\t500\t200\t300\t\n99900000\tRara\t1\t0\t1\t', 8, oficiales)
  expect(r.filas.map((x) => [x.cuenta, x.debe])).toEqual([['43000001', 10000n], ['43000002', 20000n]])
  expect(r.malas).toHaveLength(1)
})
