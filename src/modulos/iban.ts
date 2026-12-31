/** Dígitos de control del IBAN (ISO 13616): el resto de dividir entre 97 es 1. */
export const normalizarIban = (s: string) => s.toUpperCase().replace(/\s/g, '')
export function ibanCorrecto(iban: string) {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban) || (iban.startsWith('ES') && iban.length !== 24)) return false
  let resto = 0
  for (const l of iban.slice(4) + iban.slice(0, 4)) for (const d of String(parseInt(l, 36))) resto = (resto * 10 + Number(d)) % 97
  return resto === 1
}
export const ibanEnGrupos = (iban: string) => iban.replace(/(.{4})(?=.)/g, '$1 ')
