import { describe, expect, test } from 'vitest'
import { amortizadoHasta, aPorcentaje, cuadroAmortizacion, mesesCompletos, primerMes, ultimoMesAcabado, type PlanAmortizacion } from '@/modulos/activos/calculo'
import { D, sumar } from '@/modulos/dinero/calculo'
import { cortoYLargo, cuadroPrestamo } from '@/modulos/prestamos/calculo'

const plan = (x: Partial<PlanAmortizacion> = {}): PlanAmortizacion => ({ valor: 120000n, residual: 0n, porcentaje: aPorcentaje(new D(4)), inicio: '2026-07-01', previo: 0n, previoHasta: null, ...x })

describe('amortización', () => {
  test('1.200 € en 4 años desde el 1 de julio son 150 € el primer año', () => {
    const c = cuadroAmortizacion(plan())
    expect(c.map((x) => [x.anio, x.cuota])).toEqual([[2026, 15000n], [2027, 30000n], [2028, 30000n], [2029, 30000n], [2030, 15000n]])
    expect(c.at(-1)).toMatchObject({ acumulada: 120000n, queda: 0n })
  })
  test('solo cuentan los meses completos', () => {
    expect(primerMes({ inicio: '2026-07-15', previoHasta: null })).toBe('2026-08-01')
    expect(cuadroAmortizacion(plan({ inicio: '2026-07-15' }))[0]!.cuota).toBe(12500n)
    expect(mesesCompletos('2026-07-01', '2026-12-30')).toBe(5)
    expect(amortizadoHasta(plan(), '2026-07-30')).toBe(0n)
    expect(amortizadoHasta(plan(), '2026-07-31')).toBe(2500n)
    expect([ultimoMesAcabado('2027-02-28'), ultimoMesAcabado('2027-03-15'), ultimoMesAcabado('2027-01-10')]).toEqual(['2027-02-28', '2027-02-28', '2026-12-31'])
  })
  test('con años que no dan céntimos exactos, al final no sobra ni falta nada', () => {
    for (const [valor, anios] of [[100000n, 3], [99999n, 7], [123456789n, 6]] as const) {
      const c = cuadroAmortizacion(plan({ valor, porcentaje: aPorcentaje(new D(anios)), inicio: '2026-01-01' }))
      expect(sumar(c.map((x) => x.cuota))).toBe(valor); expect(c).toHaveLength(anios)
    }
  })
  test('el valor residual no se amortiza, y lo ya amortizado se respeta', () => {
    expect(cuadroAmortizacion(plan({ residual: 20000n })).at(-1)).toMatchObject({ acumulada: 100000n, queda: 20000n })
    const c = cuadroAmortizacion(plan({ previo: 90000n, previoHasta: '2026-12-31' }))
    expect(c).toEqual([{ anio: 2027, cuota: 30000n, acumulada: 120000n, queda: 0n }])
  })
  test('un terreno no se amortiza', () => { expect(cuadroAmortizacion(plan({ porcentaje: '0' }))).toEqual([]); expect(amortizadoHasta(plan({ porcentaje: '0' }), '2040-12-31')).toBe(0n) })
})

describe('préstamos', () => {
  const datos = { pendiente: 1000000n, tipo: '6', cuotas: 12, primera: '2027-01-31', cada: 1 }
  test('10.000 € al 6 % en 12 meses: cuota de 860,66 € y se devuelve todo', () => {
    const c = cuadroPrestamo(datos)
    expect(c[0]).toEqual({ numero: 1, fecha: '2027-01-31', interes: 5000n, capital: 81066n, pendiente: 918934n })
    expect(c.slice(0, -1).every((x) => x.interes + x.capital === 86066n)).toBe(true)
    expect(c[1]!.fecha).toBe('2027-02-28'); expect(c[2]!.fecha).toBe('2027-03-31')
    expect(sumar(c.map((x) => x.capital))).toBe(1000000n); expect(c.at(-1)!.pendiente).toBe(0n)
    expect(c.at(-1)!.interes + c.at(-1)!.capital - 86066n).toBeLessThan(10n)
  })
  test('sin intereses y con meses solo de intereses', () => {
    const sin = cuadroPrestamo({ ...datos, tipo: '0', cuotas: 3 })
    expect(sin.map((x) => x.capital)).toEqual([333333n, 333333n, 333334n])
    const carencia = cuadroPrestamo({ ...datos, carencia: 2 })
    expect(carencia.slice(0, 3).map((x) => [x.capital > 0n, x.interes])).toEqual([[false, 5000n], [false, 5000n], [true, 5000n]])
    expect(sumar(carencia.map((x) => x.capital))).toBe(1000000n)
  })
  test('a corto plazo, lo que vence en un año', () => {
    const c = cuadroPrestamo({ ...datos, cuotas: 24 }), r = cortoYLargo(c, '2026-12-31')
    expect(r.corto).toBe(sumar(c.slice(0, 12).map((x) => x.capital))); expect(r.corto + r.largo).toBe(1000000n)
  })
})
