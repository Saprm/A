import { buscarCuentas as porPalabras } from '@/modulos/compras/cuentas'
import type { CuentaOpcion } from './tipos'

const DINERO = [[/^banc/i, '572'], [/^(caja|efectivo)/i, '570'], [/^tarjeta/i, '5201'], [/^(capital|socios?)$/i, '100']] as const

/** Cuentas que encajan con lo escrito: «572», «430.1» (43000001), «luz» o parte del nombre. Se usa también en el navegador. */
export function buscarCuentas(todas: CuentaOpcion[], texto: string, tope = 8): CuentaOpcion[] {
  const q = texto.trim(), punto = q.match(/^(\d+)\.(\d*)$/)
  if (punto) {
    const n = todas[0]?.codigo.length ?? 8, codigo = punto[1]! + punto[2]!.padStart(n - punto[1]!.length, '0')
    return todas.filter((x) => x.codigo === codigo)
  }
  // Al escribir un número se busca esa cuenta, no la más usada de las que empiezan igual
  if (/^\d+$/.test(q)) return todas.filter((x) => x.codigo.startsWith(q)).sort((a, b) => Number(b.raiz === q) - Number(a.raiz === q) || a.codigo.localeCompare(b.codigo)).slice(0, tope)
  if (!q) return [...todas].sort((a, b) => b.usos - a.usos || a.codigo.localeCompare(b.codigo)).slice(0, tope)
  // En un asiento, «banco» es la cuenta del dinero y no la de sus comisiones
  const dinero = DINERO.find(([w]) => w.test(q))?.[1], primera = todas.filter((x) => dinero && x.codigo.startsWith(dinero)).sort((a, b) => b.usos - a.usos || a.codigo.localeCompare(b.codigo))
  return [...new Set([...primera, ...(porPalabras(todas, q, tope) as CuentaOpcion[])])].slice(0, tope)
}
