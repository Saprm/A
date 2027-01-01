import type { ClaveTexto } from '@/textos'

export const TARJETAS = { facturado: 'inicio.facturadoMes', cobrado: 'inicio.cobradoMes', pendiente: 'inicio.porCobrar', vencido: 'inicio.vencido', vencidas: 'inicio.vencidas', proximos: 'inicio.proximos', pagos: 'inicio.proximosPagos', porConfirmar: 'inicio.gastosPorConfirmar' } as const satisfies Record<string, ClaveTexto>
export type Tarjeta = keyof typeof TARJETAS

/** «cobrado.-facturado» de la preferencia guardada. Las que falten van al final, visibles. */
export function leerTarjetas(texto = '') {
  const todas = Object.keys(TARJETAS) as Tarjeta[]
  const partes = texto.split('.').map((x) => ({ x: x.replace(/^-/, '') as Tarjeta, oculta: x.startsWith('-') })).filter(({ x }, i, a) => todas.includes(x) && a.findIndex((o) => o.x === x) === i)
  return { orden: [...partes.map((p) => p.x), ...todas.filter((x) => !partes.some((p) => p.x === x))], ocultas: partes.filter((p) => p.oculta).map((p) => p.x) }
}
