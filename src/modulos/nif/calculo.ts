import type { TipoEmpresa } from '@/db/esquema'

const LETRAS = 'TRWAGMYFPDXBNJZSQVHLCKE'

export const normalizarNif = (texto: string) => texto.toUpperCase().replace(/[\s.\-/]/g, '')

/** DNI (8 cifras y letra) o NIE (X, Y o Z, 7 cifras y letra). */
export function esNifPersona(nif: string) {
  const m = nif.match(/^(\d{8}|[XYZ]\d{7})([A-Z])$/)
  if (!m) return false
  const numero = Number(m[1]!.replace(/^[XYZ]/, (l) => String('XYZ'.indexOf(l))))
  return LETRAS[numero % 23] === m[2]
}

/** Forma del NIF de una SA (letra A) o una SL (letra B): letra, siete cifras y carácter de control. */
export const tieneFormaSociedad = (nif: string) => /^[AB]\d{8}$/.test(nif)

/**
 * Carácter de control de A y B. La norma no publica el cálculo (ver docs/NORMATIVA.md):
 * por eso solo sirve para avisar, no para bloquear.
 */
export function controlSociedadCuadra(nif: string) {
  const c = [...nif.slice(1, 8)].map(Number)
  const suma = c.reduce((s, n, i) => {
    if (i % 2) return s + n
    const doble = n * 2
    return s + Math.floor(doble / 10) + (doble % 10)
  }, 0)
  return (10 - (suma % 10)) % 10 === Number(nif[8])
}

export type RevisionNif = 'correcto' | 'dudoso' | 'letra_mal' | 'no_es_sa' | 'no_es_sl' | 'forma_mal'

export function revisarNif(nif: string, tipo: TipoEmpresa): RevisionNif {
  if (tipo === 'autonomo') {
    // K, L y M: personas sin DNI ni NIE. Poco frecuentes: se avisa y se deja continuar
    if (/^[KLM]\d{7}[A-Z]$/.test(nif)) return 'dudoso'
    if (!/^(\d{8}|[XYZ]\d{7})[A-Z]$/.test(nif)) return 'forma_mal'
    return esNifPersona(nif) ? 'correcto' : 'letra_mal'
  }
  if (!tieneFormaSociedad(nif)) return 'forma_mal'
  if (tipo === 'sa' && nif[0] !== 'A') return 'no_es_sa'
  if (tipo === 'sl' && nif[0] !== 'B') return 'no_es_sl'
  return controlSociedadCuadra(nif) ? 'correcto' : 'dudoso'
}

/** NIF de cualquier entidad (Orden EHA/451/2008): letra de su forma jurídica, 7 cifras y un control que es cifra o letra. */
export function revisarNifContacto(nif: string, tipo: 'empresa' | 'autonomo' | 'particular'): RevisionNif {
  if (tipo !== 'empresa') return revisarNif(nif, 'autonomo')
  if (!/^[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]$/.test(nif)) return 'forma_mal'
  const cifra = [...'0123456789'].find((d) => controlSociedadCuadra(nif.slice(0, 8) + d))!
  return nif[8] === cifra || nif[8] === 'JABCDEFGHI'[Number(cifra)] ? 'correcto' : 'dudoso'
}
