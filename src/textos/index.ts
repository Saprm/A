import es from './es.json'

type Hojas<T, P extends string = ''> = { [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Hojas<T[K], `${P}${K}.`> }[keyof T & string]
export type ClaveTexto = Hojas<typeof es>

/** Texto de la interfaz. Para traducir el programa basta otro archivo como es.json. */
export function t(clave: ClaveTexto, valores?: Record<string, string | number>): string {
  const texto = clave.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], es)
  if (typeof texto !== 'string') return clave
  return valores ? texto.replace(/\{(\w+)\}/g, (m, k) => String(valores[k] ?? m)) : texto
}

const zona = 'Europe/Madrid'
export const fechaHora = (f: Date) => new Intl.DateTimeFormat('es-ES', { timeZone: zona, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(f)
export const fechaLarga = (f: Date) => new Intl.DateTimeFormat('es-ES', { timeZone: zona, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(f)
/** De «2026-12-31», «diciembre de 2026». */
export const nombreMes = (dia: string) => new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(dia))
export const horaDelDia = (f: Date) => Number(new Intl.DateTimeFormat('es-ES', { timeZone: zona, hour: '2-digit', hourCycle: 'h23' }).format(f))
export const tamano = (bytes: number) => bytes < 1024 * 1024
  ? `${new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 }).format(Math.max(1, bytes / 1024))} KB`
  : `${new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 }).format(bytes / 1024 / 1024)} MB`
