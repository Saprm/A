import { importe, numero, sumar } from '@/modulos/dinero/calculo'
import { cuenta, type FilaLibro } from '@/modulos/libros/calculo'
import { t } from '@/textos'
import Link from './enlace'
import { Flecha } from './movimiento'
import { Panel } from './ui'

/** Cómo queda un documento en el libro de ingresos o en el de gastos. Con la contabilidad simplificada va donde iría el asiento. */
export function Anotacion({ filas, libro, empresaId }: { filas: FilaLibro[]; libro: 'ingresos' | 'gastos'; empresaId: string }) {
  const anio = filas[0]!.fecha.slice(0, 4), linea = 'flex justify-between gap-4 py-1', cifra = 'whitespace-nowrap tabular-nums'
  return (
    <Panel>
      <h3 className="font-semibold">{t(libro === 'ingresos' ? 'libros.anotacionIngresos' : 'libros.anotacionGastos', { anio })}</h3>
      <ul className="mt-2 divide-y divide-linea">{filas.map((x) => (
        <li key={x.id} className="py-2.5"><p className="font-medium">{t(`conceptosLibro.${x.concepto}`)}</p><dl className="mt-1 text-sm">
          <div className={linea}><dt className="text-suave">{t('libros.base')}</dt><dd className={cifra}>{importe(x.base)}</dd></div>
          <div className={linea}><dt className="text-suave">{x.pct === null ? t('libros.sinIva') : `${t('libros.iva')} ${numero(x.pct)} %`}</dt><dd className={cifra}>{importe(x.cuota)}</dd></div>
          {x.recargo !== 0n && <div className={linea}><dt className="text-suave">{t('libros.recargo')}</dt><dd className={cifra}>{importe(x.recargo)}</dd></div>}
          {x.retencion !== 0n && <div className={linea}><dt className="text-suave">{t('libros.retencion')} {numero(x.retencionPct!)} %</dt><dd className={cifra}>{importe(x.retencion)}</dd></div>}
          <div className={`${linea} font-semibold`}><dt>{t(libro === 'ingresos' ? 'libros.ingreso' : 'libros.gasto')}</dt><dd className={cifra}>{cuenta(x.concepto) ? importe(x.importe) : t('libros.noCuenta')}</dd></div>
        </dl></li>))}</ul>
      {filas.length > 1 && <p className="flex justify-between gap-4 border-t border-linea pt-2.5 font-semibold"><span>{t('contabilidad.total')}</span><span className={cifra}>{importe(sumar(filas.map((x) => x.importe)))}</span></p>}
      <Link href={`/e/${empresaId}/contabilidad/libros?ver=${libro}&anio=${anio}`} className="group mt-2 flex items-center gap-1.5 font-medium text-principal hover:underline">{t('libros.verLibro')}<Flecha size={15} /></Link>
    </Panel>
  )
}
