import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'
import { ROLES } from '@/modulos/empresas/tipos'
import { esquemaEmpresa } from '@/modulos/empresas/esquema'
import { PERMISOS } from '@/modulos/permisos/calculo'
import es from '@/textos/es.json'

it('los permisos coinciden con la tabla de la especificación', () => {
  const texto = readFileSync('docs/ESPECIFICACION.md', 'utf8')
  const filas = texto.slice(texto.indexOf('| Permiso | Administrador')).split('\n').slice(2, 10).map((l) => l.split('|').slice(1, -1).map((x) => x.trim()))
  const areas = ['ventas', 'gastos', 'bancos', 'contabilidad', 'productos', 'crm', 'equipo', 'ajustes'] as const
  const nombres: Record<string, string> = {
    'Todo': 'todo', 'Ver': 'ver', 'No': 'no', 'Los suyos': 'propio', 'Lo suyo': 'propio', 'Sus tareas y horas': 'propio',
    'Ver y comentar': 'comentar', 'Ver y reservar': 'reservar', 'Importes de nómina': 'importes', 'Resumen de nóminas': 'resumen',
  }
  filas.forEach((f, i) => ROLES.forEach((r, j) => expect(PERMISOS[areas[i]!][r], `${f[0]} · ${r}`).toBe(nombres[f[j + 1]!])))
})

it('todos los textos usados existen', () => {
  const archivos = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f))
  for (const a of archivos) {
    for (const [, k] of readFileSync(path.join('src', a), 'utf8').matchAll(/\bt\('([\w.]+)'/g)) {
      expect(k!.split('.').reduce<unknown>((o, x) => (o as Record<string, unknown>)?.[x], es), `${a}: ${k}`).toBeTypeOf('string')
    }
  }
})

it('datos de empresa: exige lo mínimo y rechaza territorios sin IVA', () => {
  const base = { tipo: 'sl', razonSocial: ' Taller Ribera SL ', nombreComercial: '', nif: 'b-12345674', direccion: '', codigoPostal: '28013', municipio: '', provincia: '', email: '', telefono: '' }
  expect(esquemaEmpresa.parse(base)).toMatchObject({ razonSocial: 'Taller Ribera SL', nif: 'B12345674', nombreComercial: null })
  for (const cp of ['35001', '38001', '51001', '52001', '99999', '123', '00100']) expect(esquemaEmpresa.safeParse({ ...base, codigoPostal: cp }).success, cp).toBe(false)
  expect(esquemaEmpresa.safeParse({ ...base, razonSocial: '  ' }).success).toBe(false)
  expect(esquemaEmpresa.safeParse({ ...base, email: 'ana@' }).success).toBe(false)
})
