import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { TipoCopia } from '@/db/esquema'
import { agruparClave, copiasSobrantes, leerNombre, nombreCopia, normalizarClave, tocaCopia } from '@/modulos/copias/calculo'
import { CopiaDanada, desempaquetar, empaquetar } from '@/modulos/copias/paquete'

const copia = (f: Date, tipo: TipoCopia = 'automatica') => ({ archivo: nombreCopia(f, tipo), fecha: f, tipo })

describe('qué copias se guardan', () => {
  // Dos años de copias diarias hasta el 29/12/2026
  const dias = Array.from({ length: 730 }, (_, i) => copia(new Date(2026, 11, 29 - i, 10)))
  const sobran = new Set(copiasSobrantes(dias).map((c) => c.archivo))
  const quedan = dias.filter((c) => !sobran.has(c.archivo))

  it('conserva los 7 últimos días', () => dias.slice(0, 7).forEach((c) => expect(quedan).toContain(c)))
  it('conserva la última de cada uno de 12 meses', () => {
    expect(new Set(quedan.map((c) => c.archivo.slice(7, 14))).size).toBe(12)
    expect(quedan.map((c) => c.archivo)).toContain('cuadra_2026-01-31_100000_automatica.cuadra')
  })
  it('conserva 4 semanas', () => expect(quedan.map((c) => c.archivo.slice(7, 17))).toEqual(expect.arrayContaining(['2026-12-20', '2026-12-13'])))
  it('no guarda de más', () => expect(quedan.length).toBeLessThanOrEqual(23))
  it('repetirlo no borra nada nuevo', () => expect(copiasSobrantes(quedan)).toEqual([]))
  it('las hechas a mano no se borran nunca y de las previas quedan 5', () => {
    const otras = Array.from({ length: 9 }, (_, i) => [copia(new Date(2020, 0, i + 1), 'manual'), copia(new Date(2020, 1, i + 1), 'antes_de_actualizar')]).flat()
    const s = copiasSobrantes(otras)
    expect(s).toHaveLength(4)
    expect(s.every((c) => c.tipo === 'antes_de_actualizar')).toBe(true)
  })
})

it('toca copia si hoy no se ha hecho', () => {
  const ahora = new Date(2026, 11, 29, 0, 5)
  expect(tocaCopia(null, ahora)).toBe(true)
  expect(tocaCopia(new Date(2026, 11, 28, 23, 59), ahora)).toBe(true)
  expect(tocaCopia(new Date(2026, 11, 29, 0, 1), ahora)).toBe(false)
})

it('el nombre se lee igual que se escribe, y no admite rutas', () => {
  const f = new Date(2026, 0, 2, 3, 4, 5)
  expect(leerNombre(nombreCopia(f, 'manual'))).toEqual(copia(f, 'manual'))
  for (const x of ['../.env', 'cuadra_2026-01-02_030405_manual.cuadra/../../.env', '.env', '']) expect(leerNombre(x)).toBeNull()
})

it('la clave de recuperación se puede copiar a mano', () => {
  const k = randomBytes(32).toString('hex')
  expect(normalizarClave(` ${agruparClave(k)} `)).toBe(k)
  expect(() => normalizarClave('ABCD')).toThrow()
})

describe('paquete cifrado', () => {
  const clave = randomBytes(32).toString('hex')
  let d: string
  beforeEach(async () => { d = await mkdtemp(path.join(os.tmpdir(), 'paquete-')) })
  afterEach(() => rm(d, { recursive: true }))
  const datos = { vacio: Buffer.alloc(0), corto: Buffer.from('hola ñ €'), largo: randomBytes(700_001) }

  async function crear() {
    const entradas = []
    for (const [n, b] of Object.entries(datos)) {
      await writeFile(path.join(d, n), b)
      entradas.push({ nombre: `archivos/${n}`, ruta: path.join(d, n) })
    }
    await empaquetar([...entradas, { nombre: 'final-vacio', ruta: path.join(d, 'vacio') }], path.join(d, 'c'), clave)
  }
  it('sale lo mismo que entró', async () => {
    await crear()
    await desempaquetar(path.join(d, 'c'), path.join(d, 'fuera'), clave)
    for (const [n, b] of Object.entries(datos)) expect((await readFile(path.join(d, 'fuera/archivos', n))).equals(b)).toBe(true)
    expect(await readFile(path.join(d, 'fuera/final-vacio'))).toHaveLength(0)
  })
  it('no deja ver el contenido', async () => {
    await crear()
    expect((await readFile(path.join(d, 'c'))).includes('hola')).toBe(false)
  })
  it('detecta daños, cortes y claves equivocadas antes de escribir nada', async () => {
    await crear()
    const bueno = await readFile(path.join(d, 'c'))
    const danado = Buffer.from(bueno)
    danado[5000]! ^= 1
    for (const [b, k] of [[danado, clave], [bueno.subarray(0, -1), clave], [bueno.subarray(0, 10), clave], [Buffer.from('otra cosa que no es una copia, sino texto'), clave], [bueno, randomBytes(32).toString('hex')]] as const) {
      await writeFile(path.join(d, 'x'), b)
      await expect(desempaquetar(path.join(d, 'x'), path.join(d, 'fuera'), k)).rejects.toThrow(CopiaDanada)
    }
    await expect(readFile(path.join(d, 'fuera/archivos/corto'))).rejects.toThrow()
  })
  it('no escribe fuera de la carpeta', async () => {
    await writeFile(path.join(d, 'a'), 'x')
    await empaquetar([{ nombre: '../fuga', ruta: path.join(d, 'a') }], path.join(d, 'c'), clave)
    await expect(desempaquetar(path.join(d, 'c'), path.join(d, 'fuera'), clave)).rejects.toThrow('ruta no permitida')
  })
})
