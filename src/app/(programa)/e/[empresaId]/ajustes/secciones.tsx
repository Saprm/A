'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { FondoActivo, Latido } from '@/componentes/movimiento'
import { cx } from '@/componentes/ui'
import { t } from '@/textos'

export function Secciones({ empresaId, copias }: { empresaId: string; copias: boolean }) {
  const ruta = usePathname()
  const base = `/e/${empresaId}/ajustes`
  const secciones = [
    [`${base}/empresa`, t('ajustes.empresa')], [`${base}/usuarios`, t('ajustes.usuarios')], [`${base}/historial`, t('ajustes.historial')],
    ...(copias ? [['/copias', t('ajustes.copias')]] : []),
  ] as [string, string][]
  return (
    <nav aria-label={t('ajustes.secciones')} className="relative flex gap-1 overflow-x-auto p-1">
      <FondoActivo activa={ruta} className="rounded-full" />
      {secciones.map(([href, nombre]) => (
        <Link key={href} href={href} aria-current={ruta === href ? 'page' : undefined}
          className={cx('relative flex min-h-11 items-center rounded-full px-4 pulsable font-medium whitespace-nowrap', ruta === href ? 'font-semibold text-principal' : 'text-suave hover:bg-tinte')}><Latido>{nombre}</Latido></Link>
      ))}
    </nav>
  )
}
