'use client'
import { ChevronRight, LoaderCircle } from 'lucide-react'
import { useLinkStatus } from 'next/link'
import { usePathname } from 'next/navigation'
import { useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { cx } from './ui'

export const Girando = ({ size = 18 }: { size?: number }) => <LoaderCircle size={size} className="shrink-0 animate-spin" aria-hidden />

/** Dentro de un enlace: late mientras se abre la pantalla, para que se note que ha respondido. */
export function Latido({ children, className }: { children: ReactNode; className?: string }) {
  const { pending } = useLinkStatus()
  return <span className={cx('grid place-items-center', className, pending && 'latido')}>{children}</span>
}

/** Flecha de un enlace. Avanza al pasar por encima y gira mientras se abre la pantalla. */
export function Flecha({ size = 24 }: { size?: number }) {
  const { pending } = useLinkStatus()
  return (
    <span className="shrink-0 text-suave transition-transform duration-200 group-hover:translate-x-1 group-hover:text-principal">
      {pending ? <Girando size={size} /> : <ChevronRight size={size} aria-hidden />}
    </span>
  )
}

/** Opción marcada de un menú: cambia al pulsar, sin esperar a que el servidor conteste. */
export function useMarcada() {
  const ruta = usePathname()
  const [pulsada, setPulsada] = useState<string>(), [antes, setAntes] = useState(ruta)
  // En cuanto cambia la pantalla, manda otra vez la dirección real
  if (ruta !== antes) { setAntes(ruta); setPulsada(undefined) }
  return {
    marcada: pulsada ?? ruta,
    alPulsar: (href: string) => (e: MouseEvent) => {
      if (!e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) setPulsada(href)
    },
  }
}

/** Fondo de la opción activa. Se desliza de una a otra dentro de su `nav`, que debe ser `relative`. */
export function FondoActivo({ activa, className }: { activa: string; className: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const fondo = ref.current!
    const nav = fondo.parentElement!
    const colocar = () => {
      const e = nav.querySelector<HTMLElement>('[data-marcada]')
      fondo.hidden = !e
      if (e) Object.assign(fondo.style, { width: `${e.offsetWidth}px`, height: `${e.offsetHeight}px`, transform: `translate(${e.offsetLeft}px, ${e.offsetTop}px)` })
    }
    colocar()
    // En el móvil el menú se desplaza: la opción marcada tiene que quedar a la vista
    const marcada = nav.querySelector<HTMLElement>('[data-marcada]')
    if (marcada && (marcada.offsetLeft < nav.scrollLeft || marcada.offsetLeft + marcada.offsetWidth > nav.scrollLeft + nav.clientWidth)) nav.scrollTo({ left: marcada.offsetLeft - (nav.clientWidth - marcada.offsetWidth) / 2 })
    // La primera vez aparece ya en su sitio; después se desliza
    const cuadro = requestAnimationFrame(() => fondo.classList.add('deslizable'))
    const observador = new ResizeObserver(colocar)
    for (const e of nav.children) if (e !== fondo) observador.observe(e)
    return () => { cancelAnimationFrame(cuadro); observador.disconnect() }
  }, [activa])
  return <span ref={ref} hidden aria-hidden className={cx('pointer-events-none absolute top-0 left-0 bg-tinte', className)} />
}
