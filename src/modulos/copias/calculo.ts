import type { TipoCopia } from '@/db/esquema'

export type CopiaEnDisco = { archivo: string; fecha: Date; tipo: TipoCopia }

const dos = (n: number) => String(n).padStart(2, '0')
const dia = (f: Date) => `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}`

export function nombreCopia(fecha: Date, tipo: TipoCopia) {
  return `cuadra_${dia(fecha)}_${dos(fecha.getHours())}${dos(fecha.getMinutes())}${dos(fecha.getSeconds())}_${tipo}.cuadra`
}

export function leerNombre(archivo: string): CopiaEnDisco | null {
  const m = archivo.match(/^cuadra_(\d{4})-(\d\d)-(\d\d)_(\d\d)(\d\d)(\d\d)_(automatica|manual|antes_de_actualizar|antes_de_restaurar)\.cuadra$/)
  if (!m) return null
  const [a, me, d, h, mi, s] = m.slice(1, 7).map(Number) as [number, number, number, number, number, number]
  return { archivo, fecha: new Date(a, me - 1, d, h, mi, s), tipo: m[7] as TipoCopia }
}

/** Lunes de la semana de esa fecha, para agrupar por semanas. */
function semana(f: Date) {
  const l = new Date(f.getFullYear(), f.getMonth(), f.getDate())
  l.setDate(l.getDate() - ((l.getDay() + 6) % 7))
  return dia(l)
}

/**
 * Qué copias sobran. De las automáticas se guardan la última de cada uno de los 7 últimos días
 * con copia, de 4 semanas y de 12 meses. De las previas a actualizar o restaurar, las 5 últimas.
 * Las hechas a mano no se borran nunca solas.
 */
export function copiasSobrantes(copias: CopiaEnDisco[]): CopiaEnDisco[] {
  const recientes = [...copias].sort((a, b) => b.fecha.getTime() - a.fecha.getTime())
  const guardar = new Set<string>()
  const automaticas = recientes.filter((c) => c.tipo === 'automatica')
  for (const [cuantas, grupo] of [[7, dia], [4, semana], [12, (f: Date) => dia(f).slice(0, 7)]] as const) {
    const vistos = new Set<string>()
    for (const c of automaticas) {
      const g = grupo(c.fecha)
      if (vistos.has(g)) continue
      if (vistos.size === cuantas) break
      vistos.add(g)
      guardar.add(c.archivo)
    }
  }
  recientes.filter((c) => c.tipo.startsWith('antes_de_')).slice(0, 5).forEach((c) => guardar.add(c.archivo))
  recientes.filter((c) => c.tipo === 'manual').forEach((c) => guardar.add(c.archivo))
  return recientes.filter((c) => !guardar.has(c.archivo))
}

/** Toca copia si hoy todavía no se ha hecho ninguna automática que saliera bien. */
export const tocaCopia = (ultima: Date | null, ahora: Date) => !ultima || dia(ultima) !== dia(ahora)

/** La clave de recuperación se muestra en grupos de 4 para copiarla a mano sin equivocarse. */
export const agruparClave = (clave: string) => clave.toUpperCase().match(/.{1,4}/g)!.join('-')

export function normalizarClave(texto: string) {
  const limpia = texto.replace(/[\s-]/g, '').toLowerCase()
  if (!/^[0-9a-f]{64}$/.test(limpia)) throw new Error('La clave de recuperación debe tener 64 letras y números (de la A a la F y del 0 al 9).')
  return limpia
}
