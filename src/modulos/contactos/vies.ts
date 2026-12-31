const VIES = 'https://ec.europa.eu/taxation_customs/vies/rest-api/ms'

/**
 * Pregunta a VIES, el registro de la Comisión Europea. Solo cuentan las dos respuestas claras:
 * si el servicio o el país no contestan, no se sabe nada, y así se dice.
 */
export async function preguntarVies(pais: string, numero: string): Promise<{ valido: boolean; nombre: string | null } | null> {
  try {
    const r = await fetch(`${VIES}/${encodeURIComponent(pais)}/vat/${encodeURIComponent(numero)}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(12_000), cache: 'no-store' })
    if (!r.ok) return null
    const x = await r.json() as { isValid?: unknown; userError?: unknown; name?: unknown }
    if (x.isValid === true && x.userError === 'VALID') return { valido: true, nombre: typeof x.name === 'string' && /[^\s-]/.test(x.name) ? x.name.trim().slice(0, 300) : null }
    return x.isValid === false && x.userError === 'INVALID' ? { valido: false, nombre: null } : null
  } catch (e) {
    console.error('VIES:', (e as Error).message)
    return null
  }
}
