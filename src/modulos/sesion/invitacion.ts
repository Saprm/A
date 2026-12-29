import { createHash, timingSafeEqual } from 'node:crypto'
import { entorno } from '@/config/entorno'

const huella = (s: string) => createHash('sha256').update(s).digest()

/** En internet, solo quien tenga el enlace puede ser la primera persona. En el PC no hace falta: nadie de fuera llega. */
export function invitacionValida(codigo: string) {
  if (!entorno.demostracion) return true
  const esperada = Buffer.from(process.env.CUADRA_INVITACION_HUELLA ?? '', 'hex')
  return esperada.length === 32 && timingSafeEqual(huella(codigo), esperada)
}
