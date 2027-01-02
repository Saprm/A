'use client'
import { useEffect, useId, useRef, useState } from 'react'
import { t } from '@/textos'
import { Girando } from './movimiento'
import { cx, estiloEntrada } from './ui'

/** Campo de texto que propone opciones del servidor mientras se escribe. Se maneja entero con el teclado. */
export function Autocompletar<T extends { id: string }>({ valor, alEscribir, alElegir, url, buscar, pintar, etiqueta, placeholder, invalido, className, id, crear }: {
  valor: string; alEscribir: (v: string) => void; alElegir: (x: T) => void; /** Devuelve una lista de T. */ url?: (q: string) => string; /** Sin ir al servidor. La primera opción queda marcada al escribir, y se elige con Intro o al salir del campo. */ buscar?: (q: string) => T[]; pintar: (x: T) => { titulo: string; detalle?: string }
  etiqueta: string; placeholder?: string; invalido?: boolean; className?: string; id?: string; /** Última opción, para crear lo que no existe. */ crear?: { texto: string; hacer: () => void }
}) {
  const lista = useId()
  const [opciones, setOpciones] = useState<T[]>([])
  const [abierto, setAbierto] = useState(false), [buscando, setBuscando] = useState(false)
  const [marcada, setMarcada] = useState(-1)
  const pedido = useRef(0), espera = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(espera.current), [])

  const pedir = (q: string, ya = false) => {
    clearTimeout(espera.current)
    if (buscar) { const r = buscar(ya ? '' : q); setOpciones(r); setMarcada(!ya && q.trim() && r.length ? 0 : -1); return }
    setBuscando(true)
    const n = ++pedido.current
    espera.current = setTimeout(async () => {
      const r = await fetch(url!(q)).then((x) => (x.ok ? x.json() : [])).catch(() => [])
      // Solo vale la última búsqueda, aunque una anterior conteste más tarde
      if (n === pedido.current) { setOpciones(r as T[]); setMarcada(-1); setBuscando(false) }
    }, ya ? 0 : 150)
  }
  const cerrar = () => { setAbierto(false); setMarcada(-1) }
  const elegir = (i: number) => { cerrar(); if (i < opciones.length) alElegir(opciones[i]!); else crear?.hacer() }
  // Con la lista aún vacía no se ofrece crear: al llegar las opciones se movería justo al ir a tocarla
  const conCrear = crear && (!buscando || opciones.length > 0), esperando = buscando && !opciones.length && !!valor.trim()
  const total = opciones.length + (conCrear ? 1 : 0)
  const fila = (i: number) => cx('flex min-h-10 items-center gap-3 rounded-xl px-3 py-1.5', i === marcada && 'bg-tinte')

  return (
    <div className={cx('relative', className)}>
      <input id={id} type="text" role="combobox" autoComplete="off" aria-label={etiqueta} aria-expanded={abierto && total > 0} aria-controls={lista} aria-autocomplete="list" aria-invalid={invalido || undefined}
        aria-activedescendant={marcada >= 0 ? `${lista}-${marcada}` : undefined} placeholder={placeholder} value={valor} className={estiloEntrada}
        onFocus={(e) => { setAbierto(true); pedir(valor, true); if (buscar) e.target.select() }} onBlur={() => { if (buscar && abierto && marcada >= 0 && marcada < opciones.length) elegir(marcada); else cerrar() }}
        onChange={(e) => { alEscribir(e.target.value); setAbierto(true); pedir(e.target.value) }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setAbierto(true); setMarcada((i) => Math.min(i + 1, total - 1)) }
          if (e.key === 'ArrowUp') { e.preventDefault(); setMarcada((i) => Math.max(i - 1, -1)) }
          if (e.key === 'Enter' && abierto && marcada >= 0) { e.preventDefault(); elegir(marcada) }
          if (e.key === 'Escape' && abierto) { e.stopPropagation(); cerrar() }
        }} />
      <ul id={lista} role="listbox" aria-label={etiqueta} hidden={!abierto || !(total || esperando)} className="absolute top-full left-0 z-30 mt-1.5 max-h-72 w-full min-w-64 animate-crecer overflow-y-auto rounded-2xl border border-linea bg-panel p-1.5 shadow-xl">
        {esperando && <li role="option" aria-disabled aria-selected={false} className="flex min-h-10 items-center gap-2.5 px-3 text-suave"><Girando size={15} />{t('comun.buscando')}</li>}
        {opciones.map((o, i) => {
          const { titulo, detalle } = pintar(o)
          return <li key={o.id} id={`${lista}-${i}`} role="option" aria-selected={i === marcada} className={fila(i)} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setMarcada(i) }} onMouseDown={(e) => { e.preventDefault(); elegir(i) }}><span className="min-w-0 flex-1 truncate">{titulo}</span>{detalle && <span className="text-sm text-suave tabular-nums">{detalle}</span>}</li>
        })}
        {conCrear && <li id={`${lista}-${opciones.length}`} role="option" aria-selected={marcada === opciones.length} className={cx(fila(opciones.length), 'font-semibold text-principal')} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setMarcada(opciones.length) }} onMouseDown={(e) => { e.preventDefault(); elegir(opciones.length) }}>{crear.texto}</li>}
      </ul>
      {abierto && !buscando && !total && valor && <p role="status" className="sr-only">{t('comun.sinResultados')}</p>}
    </div>
  )
}
