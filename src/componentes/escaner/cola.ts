'use client'
import { useSyncExternalStore } from 'react'
import type { TipoArchivo } from '@/modulos/escaner/tipos'
import { t } from '@/textos'
import { apagar, leerDocumento, prepararFoto } from './leer'

// Lo que se está subiendo y leyendo. Vive fuera de las pantallas: se puede ir a otra parte del programa mientras termina.

const TOPE = 8 * 1024 * 1024
/** Evita que otra web pueda subir nada en nombre de la persona: el navegador no deja mandar esta cabecera desde fuera. */
export const CABECERA = { 'X-Cuadra': '1' }
export type Tarea = { clave: number; empresaId: string; nombre: string; estado: 'espera' | 'subiendo' | 'leyendo' | 'hecho' | 'error'; pct: number; mensaje?: string; gastoId?: string; tipo?: TipoArchivo; archivo?: Blob }

let tareas: Tarea[] = [], numero = 0, subiendo = false, leyendo = false, terminadas = 0
const avisos = new Set<() => void>(), vacia: Tarea[] = []
const poner = (nuevas: Tarea[]) => { tareas = nuevas; avisos.forEach((f) => f()) }
const cambiar = (clave: number, x: Partial<Tarea>) => poner(tareas.map((y) => (y.clave === clave ? { ...y, ...x } : y)))
const suscribir = (f: () => void) => { avisos.add(f); return () => { avisos.delete(f) } }
export const useTareas = () => useSyncExternalStore(suscribir, () => tareas, () => vacia)
/** Sube cada vez que el servidor tiene algo nuevo que enseñar. */
export const useTerminadas = () => useSyncExternalStore(suscribir, () => terminadas, () => 0)

const activa = (x: Tarea) => x.estado !== 'hecho' && x.estado !== 'error'
const avisarAlCerrar = (e: BeforeUnloadEvent) => e.preventDefault()
function arrancar() {
  if (tareas.some(activa)) addEventListener('beforeunload', avisarAlCerrar)
  else removeEventListener('beforeunload', avisarAlCerrar)
  subir()
  leer()
}

export function anadir(empresaId: string, archivos: File[]) {
  poner([...tareas.filter((x) => x.estado !== 'hecho'), ...archivos.map((f): Tarea => ({ clave: ++numero, empresaId, nombre: f.name, estado: 'espera', pct: 0, archivo: f }))])
  arrancar()
}
export const quitar = (clave: number) => poner(tareas.filter((x) => x.clave !== clave))
export function reintentar(clave: number) { cambiar(clave, { estado: 'espera', mensaje: undefined, pct: 0 }); arrancar() }
/** Un gasto que se subió y se quedó sin leer. Pasa delante de los demás. */
export function leerPendiente(empresaId: string, gastoId: string, nombre: string, tipo: TipoArchivo) {
  const suya = tareas.find((x) => x.gastoId === gastoId && activa(x))
  if (suya) poner([suya, ...tareas.filter((x) => x !== suya)])
  else poner([{ clave: ++numero, empresaId, nombre, estado: 'espera', pct: 0, gastoId, tipo }, ...tareas.filter((x) => x.gastoId !== gastoId)])
  arrancar()
}

/** Un fallo con su explicación ya escrita para la persona. */
class Explicado extends Error {}
async function pedir(url: string, x?: RequestInit) {
  const r = await fetch(url, { ...x, headers: { ...CABECERA, ...x?.headers } })
  // Sin sesión, el servidor manda a la pantalla de entrar
  if (!r.ok || r.redirected) throw new Explicado(((await r.json().catch(() => null)) as { mensaje?: string } | null)?.mensaje ?? t('escaner.fallo'))
  return r
}
const fallar = (x: Tarea, e: unknown, otro: string) => cambiar(x.clave, { estado: 'error', mensaje: e instanceof Explicado ? e.message : otro })

async function subir() {
  if (subiendo) return
  subiendo = true
  for (let x; (x = tareas.find((y) => y.estado === 'espera' && !y.gastoId)); ) {
    cambiar(x.clave, { estado: 'subiendo' })
    try {
      const foto = await prepararFoto(x.archivo!, TOPE).catch(() => { throw new Explicado(t('escaner.fotoMal')) })
      if (foto.size > TOPE) throw new Explicado(t('escaner.grande'))
      const datos = new FormData()
      datos.set('archivo', foto, x.nombre)
      const { id, tipo, leido } = await (await pedir(`/e/${x.empresaId}/compras/escaner/subir`, { method: 'POST', body: datos })).json() as { id: string; tipo: TipoArchivo; leido: boolean }
      terminadas++
      cambiar(x.clave, { gastoId: id, tipo, archivo: leido ? undefined : foto, estado: leido ? 'hecho' : 'espera' })
    } catch (e) { fallar(x, e, t('escaner.fallo')) }
    leer()
  }
  subiendo = false
  arrancarSiQueda()
}

async function leer() {
  if (leyendo) return
  leyendo = true
  for (let x; (x = tareas.find((y) => y.estado === 'espera' && y.gastoId)); ) {
    const { clave, empresaId, gastoId, tipo } = x, base = `/e/${empresaId}/compras/gastos/${gastoId}`
    cambiar(clave, { estado: 'leyendo' })
    try {
      const datos = x.archivo ?? await (await pedir(`${base}/archivo`)).blob()
      // Si no se entiende, el gasto queda igualmente para rellenarlo a mano
      const r = await leerDocumento(datos, tipo!, (pct) => cambiar(clave, { pct: Math.round(pct * 100) })).catch((e: unknown) => { console.warn('No se ha podido leer el documento', e); return { modo: 'imagen' as const, lineas: [] } })
      await anotar(empresaId, gastoId!, r)
      cambiar(clave, { estado: 'hecho', archivo: undefined })
    } catch (e) { fallar(x, e, t('escaner.fallo')) }
  }
  leyendo = false
  arrancarSiQueda()
  if (!tareas.some(activa)) await apagar()
}
const arrancarSiQueda = () => { if (!tareas.some(activa)) removeEventListener('beforeunload', avisarAlCerrar) }

/** Sin líneas, el gasto queda para rellenarlo a mano. */
export async function anotar(empresaId: string, gastoId: string, r: { modo: 'texto' | 'imagen'; lineas: { texto: string; confianza: number }[] }) {
  await pedir(`/e/${empresaId}/compras/gastos/${gastoId}/lectura`, { method: 'POST', body: JSON.stringify(r), headers: { 'Content-Type': 'application/json' } })
  terminadas++
  avisos.forEach((f) => f())
}
