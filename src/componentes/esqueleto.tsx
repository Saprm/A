import { t } from '@/textos'
import { Panel } from './ui'

const Barra = ({ className }: { className: string }) => <div className={`esqueleto rounded-lg bg-linea ${className}`} />

/** Hueco de la pantalla que se está abriendo. Sale al momento, mientras el servidor prepara los datos. */
export function Esqueleto() {
  return (
    <div role="status" className="flex flex-col gap-5">
      <span className="sr-only">{t('comun.abriendo')}</span>
      <div><Barra className="h-10 w-56 max-w-full" /><Barra className="mt-3 h-5 w-80 max-w-full" /></div>
      <Panel className="flex flex-col gap-5"><Barra className="h-6 w-40" /><Barra className="h-11 w-full" /><Barra className="h-11 w-full" /><Barra className="h-11 w-2/3" /></Panel>
    </div>
  )
}
