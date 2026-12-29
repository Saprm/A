'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cx } from '@/componentes/ui'
import { t } from '@/textos'

export function Secciones({ empresaId, propietario }: { empresaId: string; propietario: boolean }) {
  const ruta = usePathname()
  const base = `/e/${empresaId}/ajustes`
  const secciones = [
    [`${base}/empresa`, t('ajustes.empresa')], [`${base}/usuarios`, t('ajustes.usuarios')], [`${base}/historial`, t('ajustes.historial')],
    ...(propietario ? [['/copias', t('ajustes.copias')]] : []),
  ] as [string, string][]
  return (
    <nav aria-label={t('ajustes.secciones')} className="flex gap-1 overflow-x-auto p-1">
      {secciones.map(([href, nombre]) => (
        <Link key={href} href={href} aria-current={ruta === href ? 'page' : undefined}
          className={cx('flex min-h-11 items-center rounded-full px-4 font-medium whitespace-nowrap', ruta === href ? 'bg-tinte font-semibold text-principal' : 'text-suave hover:bg-tinte')}>{nombre}</Link>
      ))}
    </nav>
  )
}
