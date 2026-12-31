'use client'
import { Search } from 'lucide-react'
import { usePathname, useRouter } from 'next/navigation'
import { useRef, useTransition, type ReactNode } from 'react'
import { t } from '@/textos'
import { Girando } from './movimiento'
import { cx, estiloEntrada } from './ui'

/** Filtros de un listado. Se aplican solos y quedan en la dirección, para volver a ellos o compartirlos. */
export function Filtros({ children, q, buscar, conservar = {} }: { children?: ReactNode; q?: string; buscar?: string; conservar?: Record<string, string | undefined> }) {
  const ref = useRef<HTMLFormElement>(null), espera = useRef<ReturnType<typeof setTimeout>>(undefined)
  const router = useRouter(), ruta = usePathname()
  const [pendiente, empezar] = useTransition()
  const aplicar = () => {
    clearTimeout(espera.current)
    const p = new URLSearchParams(Object.entries(conservar).filter((x): x is [string, string] => !!x[1]))
    for (const [k, v] of new FormData(ref.current!)) if (v) p.set(k, String(v))
    empezar(() => router.replace(`${ruta}?${p}`, { scroll: false }))
  }
  return (
    <form ref={ref} role="search" onSubmit={(e) => { e.preventDefault(); aplicar() }} className="flex flex-wrap items-end gap-3"
      onChange={(e) => { clearTimeout(espera.current); espera.current = setTimeout(aplicar, (e.target as HTMLElement).dataset.escribe ? 300 : 0) }}>
      {buscar && (
        <div className="relative min-w-48 flex-1 basis-60">
          <span className="absolute inset-y-0 left-3 grid place-items-center text-suave">{pendiente ? <Girando size={16} /> : <Search size={16} aria-hidden />}</span>
          <input type="search" name="q" data-escribe aria-label={buscar} placeholder={buscar} defaultValue={q} autoComplete="off" className={cx(estiloEntrada, 'pl-9')} />
        </div>
      )}
      {children}
    </form>
  )
}

export function Selector({ nombre, etiqueta, valor, opciones }: { nombre: string; etiqueta: string; valor?: string; opciones: [string, string][] }) {
  return (
    <label className="text-sm text-suave">{etiqueta}
      <select name={nombre} defaultValue={valor ?? ''} className={cx(estiloEntrada, 'mt-1 w-auto')}>{opciones.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
    </label>
  )
}
export function Fechas({ desde, hasta }: { desde?: string; hasta?: string }) {
  return <>{([['desde', desde], ['hasta', hasta]] as const).map(([k, v]) => (
    <label key={k} className="text-sm text-suave">{t(`comun.${k}`)}<input type="date" name={k} defaultValue={v} className={cx(estiloEntrada, 'mt-1 w-auto')} /></label>
  ))}</>
}
