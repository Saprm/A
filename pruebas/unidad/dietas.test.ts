import { describe, expect, it } from 'vitest'
import { situacionCompra } from '@/modulos/compras/calculo'
import { calcularTramo, finTramo } from '@/modulos/compras/dietas'
import { repartir } from '@/modulos/dinero/calculo'

const tramo = (mas: Partial<Parameters<typeof calcularTramo>[0]>) => calcularTramo({ tipo: 'km', cantidad: '100', precio: '0.26', noche: false, extranjero: false, ...mas })

describe('kilómetros y dietas', () => {
  it('hasta 0,26 € por kilómetro no tributa; lo que pasa, sí', () => {
    expect(tramo({})).toEqual({ importe: 2600n, exceso: 0n })
    expect(tramo({ precio: '0.30' })).toEqual({ importe: 3000n, exceso: 400n })
    expect(tramo({ precio: '0.19' })).toEqual({ importe: 1900n, exceso: 0n })
    // 33,3 km son 8,658 €: se redondea a 8,66 € sin crear un exceso
    expect(tramo({ cantidad: '33.3' })).toEqual({ importe: 866n, exceso: 0n })
  })
  it.each([[false, false, 2667n], [false, true, 4808n], [true, false, 5334n], [true, true, 9135n]])('límite de la dieta: noche %s, extranjero %s', (noche, extranjero, limite) => {
    expect(tramo({ tipo: 'dieta', cantidad: '1', precio: '100', noche, extranjero })).toEqual({ importe: 10000n, exceso: 10000n - limite })
    expect(tramo({ tipo: 'dieta', cantidad: '3', precio: Number(limite) / 100, noche, extranjero })).toEqual({ importe: limite * 3n, exceso: 0n })
  })
  it('una dieta de varios días termina en el último', () => {
    expect(finTramo({ tipo: 'dieta', fecha: '2026-12-30', cantidad: '3' })).toBe('2027-01-01')
    expect(finTramo({ tipo: 'dieta', fecha: '2026-12-30', cantidad: '0' })).toBe('2026-12-30')
    expect(finTramo({ tipo: 'km', fecha: '2026-12-30', cantidad: '300' })).toBe('2026-12-30')
  })
  it('un desplazamiento no aparece como pagado', () => expect(situacionCompra({ clase: 'desplazamiento', estado: 'confirmado', total: 100n, pagado: 100n, vence: null })).toBe('en_cuenta'))
})

it('repartir por porcentaje no pierde ni un céntimo, tampoco en un abono', () => {
  expect(repartir(10001n, [3333n, 3333n, 3334n]).reduce((a, b) => a + b)).toBe(10001n)
  expect(repartir(-101n, [5000n, 5000n]).reduce((a, b) => a + b)).toBe(-101n)
})
