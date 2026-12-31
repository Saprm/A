'use client'
import Link from 'next/link'
import { FondoActivo, Latido, useMarcada } from './movimiento'
import { cx } from './ui'

/** Secciones de una misma área. */
export function Pestanas({ nombre, secciones }: { nombre: string; secciones: [string, string][] }) {
  const { marcada: ruta, alPulsar } = useMarcada()
  return (
    <nav aria-label={nombre} className="relative flex gap-1 overflow-x-auto p-1">
      <FondoActivo activa={ruta} className="rounded-full" />
      {secciones.map(([href, texto]) => {
        const activa = ruta === href || ruta.startsWith(`${href}/`)
        return <Link key={href} href={href} onClick={alPulsar(href)} data-marcada={activa || undefined} aria-current={activa ? 'page' : undefined} className={cx('relative flex min-h-10 items-center rounded-full px-4 pulsable font-medium whitespace-nowrap', activa ? 'font-semibold text-principal' : 'text-suave hover:bg-tinte')}><Latido>{texto}</Latido></Link>
      })}
    </nav>
  )
}
