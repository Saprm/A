import { importe, sumar } from '@/modulos/dinero/calculo'
import { fecha as verFecha } from '@/modulos/dinero/fechas'
import { t } from '@/textos'
import { cx } from './ui'

/** Un asiento antes de crearlo: qué cuentas y cuánto. */
export function AsientoPrevio({ fecha, concepto, apuntes, className }: { fecha: string; concepto: string; apuntes: { cuenta: string; nombre?: string; debe: bigint; haber: bigint }[]; className?: string }) {
  const col = 'py-1.5 pl-3 text-right whitespace-nowrap tabular-nums'
  return (
    <div className={cx('rounded-xl bg-fondo px-4 py-3', className)}>
      <p className="flex flex-wrap gap-x-3"><strong className="font-semibold">{concepto}</strong><span className="text-suave tabular-nums">{verFecha(fecha)}</span></p>
      <div className="max-h-96 overflow-y-auto rounded" {...(apuntes.length > 8 ? { tabIndex: 0, role: 'region', 'aria-label': concepto } : {})}>
        <table className="mt-1 w-full text-sm">
          <thead className="text-suave"><tr><th scope="col" className="py-1.5 text-left font-medium">{t('contabilidad.cuenta')}</th><th scope="col" className={cx(col, 'font-medium')}>{t('contabilidad.debe')}</th><th scope="col" className={cx(col, 'font-medium')}>{t('contabilidad.haber')}</th></tr></thead>
          <tbody className="divide-y divide-linea border-y border-linea">{apuntes.map((x, i) => <tr key={i}><td className="py-1.5"><span className="font-medium tabular-nums">{x.cuenta}</span> <span className="break-words text-suave">{x.nombre}</span></td><td className={col}>{x.debe ? importe(x.debe) : ''}</td><td className={col}>{x.haber ? importe(x.haber) : ''}</td></tr>)}</tbody>
          <tfoot><tr className="font-semibold"><th scope="row" className="py-1.5 text-left">{t('contabilidad.total')}</th><td className={col}>{importe(sumar(apuntes.map((x) => x.debe)))}</td><td className={col}>{importe(sumar(apuntes.map((x) => x.haber)))}</td></tr></tfoot>
        </table>
      </div>
    </div>
  )
}
