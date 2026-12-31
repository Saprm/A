'use client'
import Link from 'next/link'
import { FondoActivo, Latido, useMarcada } from '@/componentes/movimiento'
import { cx } from '@/componentes/ui'
import { t } from '@/textos'

export function Secciones({ empresaId, copias }: { empresaId: string; copias: boolean }) {
  const { marcada: ruta, alPulsar } = useMarcada()
  const base = `/e/${empresaId}/ajustes`
  const secciones = [
    [`${base}/empresa`, t('ajustes.empresa')], [`${base}/usuarios`, t('ajustes.usuarios')], [`${base}/historial`, t('ajustes.historial')],
    ...(copias ? [['/copias', t('ajustes.copias')]] : []),
  ] as [string, string][]
  return (
    <nav aria-label={t('ajustes.secciones')} className="relative flex gap-1 overflow-x-auto p-1">
      <FondoActivo activa={ruta} className="rounded-full" />
      {secciones.map(([href, nombre]) => (
        <Link key={href} href={href} onClick={alPulsar(href)} data-marcada={ruta === href || undefined} aria-current={ruta === href ? 'page' : undefined}
          className={cx('relative flex min-h-10 items-center rounded-full px-4 pulsable font-medium whitespace-nowrap', ruta === href ? 'font-semibold text-principal' : 'text-suave hover:bg-tinte')}><Latido>{nombre}</Latido></Link>
      ))}
    </nav>
  )
}
