import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buscarCuentas } from '@/modulos/contabilidad/buscar'
import { lineaBalance, lineaResultado, MODELOS } from '@/modulos/contabilidad/modelos'
import { lado, significado } from '@/modulos/contabilidad/significados'
import es from '@/textos/es.json'

const plan = [...fs.readFileSync('src/db/migraciones/0004_plan_cuentas.sql', 'utf8').matchAll(/\('(pymes|normal)', '(\d{3,})'/g)].map((m) => m[2]!)

describe('balance y pérdidas y ganancias oficiales', () => {
  it('cada cuenta de los dos planes tiene su línea, su significado y su lado', () => {
    expect(plan.length).toBeGreaterThan(1200)
    for (const c of plan) {
      if (/^[67]/.test(c)) expect(lineaResultado(c), c).toBeTruthy()
      else for (const s of [1n, -1n]) expect(lineaBalance(c, s), c).toBeTruthy()
      expect(significado(c), c).not.toBe('')
      expect(lado(c, true), c).toMatch(/Debe/)
    }
  })
  it('cada línea tiene nombre y cuelga de un solo bloque', () => {
    for (const lineas of Object.values(MODELOS)) {
      const ids = lineas.map((l) => l.id)
      for (const l of lineas) expect(es.modelos, l.id).toHaveProperty(l.id)
      expect(lineas.flatMap((l) => l.suma ?? []).sort()).toEqual(ids.filter((x) => lineas.find((l) => l.id === x)!.nivel > 0).sort())
    }
  })
  it.each([['57200000', -1n, 'ac6'], ['43000001', 5n, 'ac21'], ['43800001', -5n, 'pc42'], ['40700000', 5n, 'ac1'], ['52010001', -5n, 'pc21'], ['55100001', 5n, 'ac4'], ['55100001', -5n, 'pc23'], ['10300000', 5n, 'pn12'], ['10340000', 5n, 'pc23'], ['28100000', -5n, 'anc2'], ['24030000', 5n, 'anc4'], ['55000000', 5n, 'pn11'], ['47510000', -5n, 'pc42'], ['47300000', 5n, 'ac23']])('%s con saldo %s va a %s', (c, s, id) => expect(lineaBalance(c, s)!.id).toBe(id))
  it.each([['69300000', 'r2'], ['69310000', 'r4'], ['79500000', 'r6'], ['79510000', 'r10'], ['63100000', 'r7'], ['63000000', 'r17'], ['67800000', 'r11b'], ['74600000', 'r9']])('%s va a %s', (c, id) => expect(lineaResultado(c)).toBe(id))
})

describe('buscar una cuenta mientras se escribe', () => {
  const x = (codigo: string, nombre: string, raiz: string, usos = 0) => ({ codigo, nombre, raiz, usos })
  const todas = [x('43000000', 'Clientes', '430'), x('43000001', 'Bar La Marina SL', '430', 30), x('43100000', 'Clientes, efectos', '431'), x('57200000', 'Bancos e instituciones de crédito', '572', 90), x('62800000', 'Suministros', '628', 2), x('57000000', 'Caja, euros', '570')]
  const halla = (q: string) => buscarCuentas(todas, q).map((c) => c.codigo)
  it('por número, empieza por la cuenta exacta', () => { expect(halla('430')[0]).toBe('43000000'); expect(halla('572')).toEqual(['57200000']); expect(halla('43000001')).toEqual(['43000001']) })
  it('con un punto en lugar de los ceros', () => { expect(halla('430.1')).toEqual(['43000001']); expect(halla('572.')).toEqual(['57200000']) })
  it('por nombre o por una palabra corriente', () => { expect(halla('marina')).toEqual(['43000001']); expect(halla('luz')).toEqual(['62800000']); expect(halla('credito')).toEqual(['57200000']) })
  it('sin escribir nada, las que más se usan', () => expect(halla('')[0]).toBe('57200000'))
})
