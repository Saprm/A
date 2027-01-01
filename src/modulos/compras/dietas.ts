import { aCentimos, D, type Numero } from '@/modulos/dinero/calculo'
import { sumarDias } from '@/modulos/dinero/fechas'
import type { TipoTramo } from './tipos'

/**
 * Lo que una persona puede recibir sin que tribute en su nómina (artículo 9 del Reglamento del IRPF, RD 439/2007, y Orden HFP/792/2023).
 * Comprobado en el BOE el 02/01/2027.
 */
export const EXENTO = { km: '0.26', dieta: { noche: { espana: '53.34', extranjero: '91.35' }, dia: { espana: '26.67', extranjero: '48.08' } } } as const

export type Tramo = { tipo: TipoTramo; cantidad: Numero; precio: Numero; noche: boolean; extranjero: boolean }
export const limiteDe = (x: Pick<Tramo, 'tipo' | 'noche' | 'extranjero'>) => (x.tipo === 'km' ? EXENTO.km : EXENTO.dieta[x.noche ? 'noche' : 'dia'][x.extranjero ? 'extranjero' : 'espana'])

/** El importe y la parte que pasa del límite, que tributa. */
export function calcularTramo(x: Tramo) {
  const importe = aCentimos(new D(x.cantidad).times(x.precio)), libre = aCentimos(new D(x.cantidad).times(limiteDe(x)))
  return { importe, exceso: importe > libre ? importe - libre : 0n }
}

/** Una dieta de tres días que empieza el 5 termina el 7. */
export const finTramo = (x: { tipo: TipoTramo; fecha: string; cantidad: Numero }) => (x.tipo === 'dieta' ? sumarDias(x.fecha, Math.max(0, Math.ceil(Number(x.cantidad)) - 1)) : x.fecha)
