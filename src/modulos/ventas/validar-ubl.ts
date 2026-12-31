import { validate } from 'beleglint'

/** Pasa la factura por los esquemas de OASIS y las reglas oficiales de la Comisión Europea para EN 16931. Devuelve lo que falla. */
export async function validarUbl(xml: string): Promise<string[]> {
  const r = await validate(new TextEncoder().encode(xml), { ruleSet: 'en16931-ubl-invoice' })
  if (r.valid && r.complete) return []
  const fallos = r.findings.filter((x) => x.severity === 'error').map((x) => `${x.ruleId} ${x.message}`)
  return fallos.length ? fallos : ['La validación no se completó']
}
