/** Fechas de calendario como texto «2027-01-31», sin horas ni zonas que las muevan de día. */
export const hoy = (ahora = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(ahora)
export const esFecha = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s)
export const sumarDias = (s: string, dias: number) => new Date(Date.parse(s) + dias * 86_400_000).toISOString().slice(0, 10)
export const diasEntre = (desde: string, hasta: string) => Math.round((Date.parse(hasta) - Date.parse(desde)) / 86_400_000)
export const fecha = (s: string) => s.split('-').reverse().join('/')
export const finMes = (s: string) => sumarDias(sumarMeses(inicioMes(s), 1), -1)
export const inicioMes = (s: string) => `${s.slice(0, 7)}-01`
/** Primer día del mes anterior. */
export function mesAnterior(s: string) {
  const [a, m] = s.split('-').map(Number)
  return m === 1 ? `${a! - 1}-12-01` : `${a}-${String(m! - 1).padStart(2, '0')}-01`
}
/** El mismo día de otro mes, o el último si ese mes es más corto. */
export function sumarMeses(s: string, meses: number) {
  const [a, m, d] = s.split('-').map(Number) as [number, number, number]
  const n = a * 12 + m - 1 + meses, anio = Math.floor(n / 12), mes = (n % 12) + 1
  return `${anio}-${String(mes).padStart(2, '0')}-${String(Math.min(d, new Date(Date.UTC(anio, mes, 0)).getUTCDate())).padStart(2, '0')}`
}
