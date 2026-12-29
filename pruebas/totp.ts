import { createHmac } from 'node:crypto'

/** Código de 6 cifras como el que daría la aplicación del móvil (RFC 6238). */
export function totp(secreto: string) {
  const bits = [...secreto].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('')
  const clave = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)))
  const cuenta = Buffer.alloc(8)
  cuenta.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)))
  const h = createHmac('sha1', clave).update(cuenta).digest()
  const i = h[19]! & 15
  return String((h.readUInt32BE(i) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}
