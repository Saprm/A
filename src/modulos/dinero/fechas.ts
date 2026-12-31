/** Fechas de calendario como texto «2027-01-31», sin horas ni zonas que las muevan de día. */
export const hoy = (ahora = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(ahora)
export const esFecha = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s)
export const sumarDias = (s: string, dias: number) => new Date(Date.parse(s) + dias * 86_400_000).toISOString().slice(0, 10)
export const fecha = (s: string) => s.split('-').reverse().join('/')
export const inicioMes = (s: string) => `${s.slice(0, 7)}-01`
/** Primer día del mes anterior. */
export function mesAnterior(s: string) {
  const [a, m] = s.split('-').map(Number)
  return m === 1 ? `${a! - 1}-12-01` : `${a}-${String(m! - 1).padStart(2, '0')}-01`
}
