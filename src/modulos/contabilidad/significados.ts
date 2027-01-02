import { t, type ClaveTexto } from '@/textos'
import textos from '@/textos/es.json'
import { lineaBalance } from './modelos'

/** Para qué sirve una cuenta, en una frase. Textos fijos, sin IA (apartado 7.4). */
export function significado(cuenta: string) {
  for (let n = Math.min(4, cuenta.length); n > 0; n--) if (`c${cuenta.slice(0, n)}` in textos.significados) return t(`significados.c${cuenta.slice(0, n)}` as ClaveTexto)
  return ''
}

/** Qué quiere decir que esa cuenta esté en el Debe o en el Haber. */
export function lado(cuenta: string, alDebe: boolean) {
  const cual = /^6/.test(cuenta) ? 'gasto' : /^7/.test(cuenta) ? 'ingreso' : /^(28|29|39|49[03]|59)/.test(cuenta) ? 'rebaja' : /^57/.test(cuenta) ? 'dinero' : /^1/.test(cuenta) || lineaBalance(cuenta, alDebe ? 1n : -1n)?.lado === 'pasivo' ? 'deuda' : 'activo'
  // Una cuenta que puede ser derecho o deuda, como la de un socio, se explica por los dos lados
  const doble = lineaBalance(cuenta, 1n)?.lado !== lineaBalance(cuenta, -1n)?.lado
  const clave = doble ? 'doble' : /^(1[0-3]|[89])/.test(cuenta) ? 'patrimonio' : cual
  return t(`lados.${clave}_${alDebe ? 'debe' : 'haber'}`)
}
