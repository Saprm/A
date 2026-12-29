import { describe, expect, it } from 'vitest'
import { normalizarNif, revisarNif } from '@/modulos/nif/calculo'

describe('NIF', () => {
  it('ejemplo del Ministerio del Interior', () => expect(revisarNif('12345678Z', 'autonomo')).toBe('correcto'))
  it('letra equivocada', () => expect(revisarNif('12345678A', 'autonomo')).toBe('letra_mal'))
  it('NIE: X vale 0, Y vale 1 y Z vale 2', () => {
    expect(revisarNif('X1234567L', 'autonomo')).toBe('correcto')
    expect(revisarNif('Y1234567X', 'autonomo')).toBe('correcto')
    expect(revisarNif('Z1234567R', 'autonomo')).toBe('correcto')
  })
  it('sociedades: letra según el tipo y control', () => {
    // Públicos: Telefónica y El Corte Inglés
    expect(revisarNif('A28015865', 'sa')).toBe('correcto')
    expect(revisarNif('A28017895', 'sa')).toBe('correcto')
    expect(revisarNif('A28015865', 'sl')).toBe('no_es_sl')
    expect(revisarNif('B12345674', 'sa')).toBe('no_es_sa')
    expect(revisarNif('B12345674', 'sl')).toBe('correcto')
    expect(revisarNif('B12345670', 'sl')).toBe('dudoso')
    expect(revisarNif('12345678Z', 'sl')).toBe('forma_mal')
  })
  it('admite espacios, puntos, guiones y minúsculas', () => expect(normalizarNif(' b-12.345 674 ')).toBe('B12345674'))
})
