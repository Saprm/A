import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto'
import { entorno } from '@/config/entorno'

// La llave sale del secreto del programa, que vive fuera de la base de datos: quien se lleve solo la base no puede leerla
const llave = () => Buffer.from(hkdfSync('sha256', entorno.secreto, '', 'cuadra:claves-guardadas', 32))

/** Atada a su empresa: copiada a otra, no se abre. */
export function cifrar(texto: string, empresaId: string) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', llave(), iv)
  c.setAAD(Buffer.from(empresaId))
  const datos = Buffer.concat([c.update(texto, 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), datos]).toString('base64')
}

/** Nada si no se puede abrir: pasa si el secreto del programa ha cambiado. */
export function descifrar(guardado: string, empresaId: string) {
  try {
    const b = Buffer.from(guardado, 'base64'), d = createDecipheriv('aes-256-gcm', llave(), b.subarray(0, 12), { authTagLength: 16 })
    d.setAAD(Buffer.from(empresaId)).setAuthTag(b.subarray(12, 28))
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')
  } catch {
    return null
  }
}
