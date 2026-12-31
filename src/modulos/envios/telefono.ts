/**
 * Teléfono como lo pide WhatsApp: prefijo del país y número, solo cifras.
 * Nueve cifras sin prefijo son un número español. Cualquier otro sin prefijo no se puede adivinar.
 */
export function telefonoWhatsapp(v: string): string | null {
  const limpio = v.replace(/[\s().\-/]/g, '')
  if (/^(\+|00)[1-9]\d{7,14}$/.test(limpio)) return limpio.replace(/^(\+|00)/, '')
  return /^[6789]\d{8}$/.test(limpio) ? `34${limpio}` : null
}
