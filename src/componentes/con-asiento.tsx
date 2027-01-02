import type { ReactNode } from 'react'
import { t } from '@/textos'

/** El documento y su asiento en la misma pantalla: al lado en un ordenador, debajo en un móvil. */
export function ConAsiento({ principal, asiento, titulo, children }: { /** Si lo de al lado no es un asiento. */ titulo?: string; principal: ReactNode; asiento: ReactNode; /** Total, cobros y demás. */ children: ReactNode }) {
  if (!asiento) return <div className="grid items-start gap-5 lg:grid-cols-3"><div className="flex min-w-0 flex-col gap-5 lg:col-span-2">{principal}</div><div className="flex min-w-0 flex-col gap-5">{children}</div></div>
  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-5">{principal}<div className="grid min-w-0 items-start gap-5 *:min-w-0 sm:grid-cols-2">{children}</div></div>
      <section aria-labelledby="titulo-asientos" className="flex min-w-0 flex-col gap-3">
        <h2 id="titulo-asientos" className="text-lg font-semibold xl:sr-only">{titulo ?? t('ventas.asientos')}</h2>
        {asiento}
      </section>
    </div>
  )
}
