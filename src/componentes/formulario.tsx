'use client'
import { useActionState, useEffect, useRef, type ReactNode } from 'react'
import { t } from '@/textos'
import { Girando } from './movimiento'
import { Aviso, Boton } from './ui'

export type Resultado = { ok?: boolean; mensaje?: string; errores?: Record<string, string>; valores?: Record<string, string>; vez?: number; /** Lo recién creado, para usarlo sin cambiar de pantalla. */ creado?: { id: string } }
export type Accion = (previo: Resultado, datos: FormData) => Promise<Resultado>

type Props = {
  accion: Accion
  boton: string
  enviando?: string
  children: (r: Resultado) => ReactNode
  /** Con nombre, lo escrito se conserva en esta pestaña hasta guardarlo. */
  borrador?: string
  className?: string
  alTerminar?: (r: Resultado) => void
}

export function Formulario({ accion, boton, enviando = t('comun.guardando'), children, borrador, className, alTerminar }: Props) {
  const ref = useRef<HTMLFormElement>(null)
  const avisoBorrador = useRef<HTMLParagraphElement>(null)
  const [r, enviar, pendiente] = useActionState<Resultado, FormData>(async (previo, datos) => {
    try {
      const nuevo = await accion(previo, datos)
      if (nuevo.ok && borrador) sessionStorage.removeItem(borrador)
      if (nuevo.ok) alTerminar?.(nuevo)
      return { ...nuevo, vez: (previo.vez ?? 0) + 1 }
    } catch (e) {
      // Las redirecciones de Next viajan como error: hay que dejarlas pasar
      if (String((e as { digest?: unknown })?.digest).startsWith('NEXT_')) {
        if (borrador) sessionStorage.removeItem(borrador)
        throw e
      }
      return { mensaje: t('comun.errorInesperado'), valores: Object.fromEntries([...datos].map(([k, v]) => [k, String(v)])), vez: (previo.vez ?? 0) + 1 }
    }
  }, {})

  useEffect(() => {
    if (!borrador || !ref.current) return
    const f = ref.current
    let hay = false
    for (const [k, v] of Object.entries(JSON.parse(sessionStorage.getItem(borrador) || '{}') as Record<string, string>)) {
      const c = f.elements.namedItem(k)
      if ((c instanceof HTMLInputElement || c instanceof HTMLSelectElement) && v && c.value !== v) { c.value = v; hay = true }
    }
    if (hay && avisoBorrador.current) avisoBorrador.current.hidden = false
  }, [borrador])

  // Tras un error, el foco va al primer campo que hay que revisar
  useEffect(() => {
    if (r.errores) ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [r])

  return (
    <form ref={ref} action={enviar} noValidate className={className}
      onInput={() => { if (borrador && ref.current) sessionStorage.setItem(borrador, JSON.stringify(Object.fromEntries([...new FormData(ref.current)].filter(([k]) => !k.startsWith('$'))))) }}>
      {borrador && <p ref={avisoBorrador} hidden role="status" className="mb-5 rounded-xl bg-tinte px-4 py-3">{t('empresa.borrador')}</p>}
      {/* Al cambiar la clave, los campos vuelven a pintarse con lo que se envió */}
      {/* Bloqueados mientras se envía: lo que se escribiera entonces se perdería */}
      <fieldset key={r.vez ?? 0} disabled={pendiente} className="flex min-w-0 flex-col gap-5">{children(r)}</fieldset>
      {r.mensaje && <Aviso tono={r.ok ? 'correcto' : 'error'} className="mt-5">{r.mensaje}</Aviso>}
      <Boton type="submit" tono="principal" disabled={pendiente} className="mt-6 w-full sm:w-auto">{pendiente && <Girando />}{pendiente ? enviando : boton}</Boton>
    </form>
  )
}
