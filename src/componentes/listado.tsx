import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { t } from '@/textos'
import { cx, estiloBoton, Panel } from './ui'

export type Parametros = Record<string, string | undefined>

/** Dirección con unos filtros cambiados. Lo vacío se quita. */
export function conFiltros(p: Parametros, cambios: Parametros) {
  const q = new URLSearchParams(Object.entries({ ...p, ...cambios }).filter((x): x is [string, string] => !!x[1]))
  return `?${q}`
}
export const leerPagina = (p: Parametros) => { const n = Number(p.pagina); return Number.isInteger(n) && n > 0 && n < 1e6 ? n : 1 }

export function Paginas({ p, cuantos, porPagina }: { p: Parametros; cuantos: number; porPagina: number }) {
  const actual = leerPagina(p), de = Math.max(1, Math.ceil(cuantos / porPagina))
  if (de === 1) return <p className="pt-4 text-sm text-suave">{cuantos === 1 ? t('comun.unResultado') : t('comun.resultados', { n: cuantos })}</p>
  return (
    <nav aria-label={t('comun.paginas')} className="flex flex-wrap items-center gap-2 pt-4">
      <span className="mr-auto text-sm text-suave tabular-nums">{t('comun.resultados', { n: cuantos })}</span>
      {actual > 1 && <Link className={estiloBoton()} href={conFiltros(p, { pagina: String(actual - 1) })}><ChevronLeft size={16} aria-hidden />{t('comun.anterior')}</Link>}
      <span className="px-2 text-sm tabular-nums">{t('comun.pagina', { n: actual, de })}</span>
      {actual < de && <Link className={estiloBoton()} href={conFiltros(p, { pagina: String(actual + 1) })}>{t('comun.siguiente')}<ChevronRight size={16} aria-hidden /></Link>}
    </nav>
  )
}

export const celda = 'py-2.5 pr-4 last:pr-0'
export function Th({ children, derecha, className, ordenar }: { children: ReactNode; derecha?: boolean; className?: string; ordenar?: { p: Parametros; campo: string; nombre: string } }) {
  const activo = ordenar && ordenar.p.orden === ordenar.campo
  const asc = ordenar?.p.sentido === 'asc'
  return (
    <th scope="col" aria-sort={activo ? (asc ? 'ascending' : 'descending') : undefined} className={cx(celda, 'border-b border-linea text-sm font-medium text-suave', derecha ? 'text-right' : 'text-left', className)}>
      {ordenar
        ? <Link href={conFiltros(ordenar.p, { orden: ordenar.campo, sentido: activo && !asc ? 'asc' : 'desc', pagina: undefined })} aria-label={t('comun.ordenarPor', { campo: ordenar.nombre })} className="inline-flex items-center gap-1 rounded hover:text-texto">
            {children}{activo && (asc ? <ArrowUp size={13} aria-hidden /> : <ArrowDown size={13} aria-hidden />)}
          </Link>
        : children}
    </th>
  )
}

export function Vacio({ Icono, titulo, texto, children }: { Icono: LucideIcon; titulo: string; texto: string; children?: ReactNode }) {
  return (
    <Panel className="flex flex-col items-start gap-2 sm:p-8">
      <Icono size={26} className="text-principal" aria-hidden /><h2 className="text-lg font-semibold">{titulo}</h2><p className="max-w-prose text-suave">{texto}</p>
      {children && <div className="mt-2 flex flex-wrap gap-2.5">{children}</div>}
    </Panel>
  )
}

/** Pareja de nombre y valor de una ficha. */
export function Dato({ nombre, children }: { nombre: string; children: ReactNode }) {
  return <div className="min-w-0"><dt className="text-sm text-suave">{nombre}</dt><dd className="break-words">{children || <span className="text-suave">{t('comun.ningunValor')}</span>}</dd></div>
}
