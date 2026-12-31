'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { FondoActivo, Latido, useMarcada } from './movimiento'
import { cx } from './ui'

/** Secciones de una misma área. */
export function Pestanas({ nombre, secciones }: { nombre: string; secciones: [string, string][] }) {
  const { marcada: ruta, alPulsar } = useMarcada()
  const router = useRouter()
  // Una sección puede colgar de otra: vale la más concreta
  const actual = secciones.map(([href]) => href).filter((h) => ruta === h || ruta.startsWith(`${h}/`)).sort((a, b) => b.length - a.length)[0]
  // En el móvil no caben todas: las que quedan fuera de la vista no se preparan solas y tardarían en responder
  const rutas = secciones.map(([href]) => href).join(' ')
  useEffect(() => { for (const href of rutas.split(' ')) router.prefetch(href) }, [router, rutas])
  return (
    <nav aria-label={nombre} className="relative flex gap-1 overflow-x-auto p-1">
      <FondoActivo activa={ruta} className="rounded-full" />
      {secciones.map(([href, texto]) => {
        const activa = href === actual
        return <Link key={href} href={href} onClick={alPulsar(href)} data-marcada={activa || undefined} aria-current={activa ? 'page' : undefined} className={cx('relative flex min-h-10 items-center rounded-full px-4 pulsable font-medium whitespace-nowrap', activa ? 'font-semibold text-principal' : 'text-suave hover:bg-tinte')}><Latido>{texto}</Latido></Link>
      })}
    </nav>
  )
}
