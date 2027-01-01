'use client'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { t } from '@/textos'
import { alSalir } from './salida'

type Respuesta = { id: string | null; errores: Record<string, string>; mensaje?: string }
export type EstadoGuardado = 'guardado' | 'pendiente' | 'guardando' | 'revisar' | 'nuevo'

/**
 * Guardado automático de un borrador: de uno en uno, y siempre lo último escrito. Al salir se guarda lo que quede y los listados se ponen al día.
 * `guardar` y `alCrear` tienen que ser siempre la misma función.
 */
export function useBorrador<D extends object, R extends Respuesta>({ inicial, id: idInicial, primera, guardar, alCrear }: { inicial: D; id: string | null; /** Cómo está el borrador al abrirlo. */ primera: R; guardar: (id: string | null, d: D) => Promise<R>; /** Recibe el identificador del documento recién creado y devuelve su dirección. */ alCrear: (id: string) => string }) {
  const router = useRouter()
  const [d, setD] = useState(inicial), [id, setId] = useState(idInicial), [r, setR] = useState<R>(primera)
  const [estado, setEstado] = useState<EstadoGuardado>(idInicial ? 'guardado' : 'nuevo')
  const ultimo = useRef(d), idActual = useRef(idInicial), hecho = useRef(d), cola = useRef<Promise<unknown>>(Promise.resolve()), espera = useRef<ReturnType<typeof setTimeout>>(undefined), tocado = useRef(false), saliendo = useRef(false)
  // Algo elegido cuyos datos vienen del servidor: lo que se guarde mientras tanto los espera
  const trayendo = useRef<Promise<unknown>>(undefined)

  const enviar = useCallback((): Promise<R | null> => {
    clearTimeout(espera.current)
    const turno = cola.current.then(async () => {
      if (trayendo.current) { setEstado('guardando'); await trayendo.current }
      clearTimeout(espera.current)
      const ahora = ultimo.current
      if (ahora === hecho.current && idActual.current) return null
      setEstado('guardando')
      let g: R
      try {
        g = await guardar(idActual.current, ahora)
      } catch (e) {
        if (String((e as { digest?: unknown })?.digest).startsWith('NEXT_')) throw e
        g = { ...primera, id: idActual.current, errores: {}, mensaje: t('comun.errorInesperado') }
      }
      const bien = !g.mensaje && !Object.keys(g.errores).length
      setR(g)
      if (bien) {
        hecho.current = ahora
        if (!idActual.current && g.id) {
          idActual.current = g.id
          setId(g.id)
          // Cambiar la dirección cancela la página que se esté abriendo: si ya se ha pulsado otra cosa, no se toca
          if (!saliendo.current) history.replaceState(null, '', alCrear(g.id))
        }
      }
      setEstado(!bien ? 'revisar' : ultimo.current === ahora && !trayendo.current ? 'guardado' : 'pendiente')
      return g
    })
    cola.current = turno.catch(() => {})
    return turno
  }, [guardar, alCrear, primera])

  const cambiar = useCallback((x: Partial<D> | ((antes: D) => Partial<D>)) => {
    const nuevo = { ...ultimo.current, ...(typeof x === 'function' ? x(ultimo.current) : x) }
    ultimo.current = nuevo
    tocado.current = true
    setD(nuevo)
    setEstado('pendiente')
    clearTimeout(espera.current)
    espera.current = setTimeout(enviar, 900)
  }, [enviar])

  const esperar = useCallback((p: Promise<unknown>) => {
    tocado.current = true
    setEstado('pendiente')
    const fin: Promise<unknown> = p.catch(() => {}).finally(() => { if (trayendo.current === fin) trayendo.current = undefined })
    trayendo.current = fin
  }, [])
  /** Para borrarlo: lo pendiente ya no se guarda. */
  const soltar = useCallback(async () => { clearTimeout(espera.current); await cola.current; hecho.current = ultimo.current; return idActual.current }, [])

  useEffect(() => {
    const avisar = (e: BeforeUnloadEvent) => { if (tocado.current && ultimo.current !== hecho.current) { enviar(); e.preventDefault() } }
    const dejar = alSalir(() => { saliendo.current = true })
    saliendo.current = false
    addEventListener('beforeunload', avisar)
    return () => {
      saliendo.current = true
      dejar()
      removeEventListener('beforeunload', avisar)
      if (!tocado.current) return
      const pendiente = ultimo.current !== hecho.current || trayendo.current ? enviar() : Promise.resolve()
      pendiente.catch(() => {}).finally(() => router.refresh())
    }
  }, [enviar, router])

  return { d, id, r, estado, cambiar, enviar, esperar, soltar }
}
