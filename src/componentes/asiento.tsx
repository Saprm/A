import { CircleQuestionMark } from 'lucide-react'
import Link from './enlace'
import type { Porque } from '@/modulos/contabilidad/porque'
import type { AsientoLista } from '@/modulos/contabilidad/servicio'
import { euros, importe } from '@/modulos/dinero/calculo'
import { fecha } from '@/modulos/dinero/fechas'
import { t } from '@/textos'
import { Dialogo } from './dialogo'
import { Boton, Panel, Pildora } from './ui'

/** Un asiento con sus apuntes y su explicación. */
export function AsientoTabla({ a, empresaId, porque, conDocumento }: { a: AsientoLista; empresaId: string; porque: Porque; conDocumento?: boolean }) {
  const col = 'py-1.5 pl-3 text-right whitespace-nowrap'
  const nombre = t('contabilidad.asiento', { n: a.numero })
  return (
    <Panel className="p-4 sm:p-5" aria-label={nombre}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="font-semibold">{nombre}</h3><span className="text-suave tabular-nums">{fecha(a.fecha)}</span><span className="min-w-0 flex-1 basis-40 break-words">{a.concepto}</span>
        {conDocumento && <Link href={`/e/${empresaId}/${a.reembolsoId ? 'compras/devolver' : a.compraId ? `compras/gastos/${a.compraId}` : `ventas/facturas/${a.documentoId}`}`} className="rounded px-1 font-medium text-principal hover:underline">{t(a.reembolsoId ? 'contabilidad.verReembolso' : a.compraId ? 'contabilidad.verGasto' : 'contabilidad.verFactura')}</Link>}
        <Dialogo titulo={t('asientos.titulo')} disparador={<Boton aria-label={`${t('contabilidad.porque')} ${nombre}`} className="px-4"><CircleQuestionMark size={16} aria-hidden />{t('contabilidad.porque')}</Boton>}>
          <div className="flex flex-col gap-4">
            <section><h3 className="font-semibold">{t('asientos.que')}</h3><p className="mt-1">{porque.que}</p></section>
            <section><h3 className="font-semibold">{t('asientos.cuentas')}</h3>
              <ul className="mt-2 flex flex-col gap-2.5">{porque.cuentas.map((x, i) => (
                <li key={i} className="rounded-xl bg-fondo p-3"><p className="flex flex-wrap items-center gap-2"><strong className="min-w-0 flex-1 font-semibold">{x.cuenta} · {x.nombre}</strong><Pildora tono="neutro">{t(x.debe ? 'asientos.enDebe' : 'asientos.enHaber')} {euros(x.debe || x.haber)}</Pildora></p><p className="mt-1">{x.texto}</p></li>
              ))}</ul>
              {porque.notas.map((n) => <p key={n} className="mt-2.5 text-suave">{n}</p>)}</section>
            <section><h3 className="font-semibold">{t('asientos.despues')}</h3><p className="mt-1">{porque.despues}</p></section>
          </div>
        </Dialogo>
      </div>
      <table className="mt-2 w-full">
        <thead className="text-sm text-suave"><tr><th scope="col" className="py-1.5 text-left font-medium">{t('contabilidad.cuenta')}</th><th scope="col" className={`${col} font-medium`}>{t('contabilidad.debe')}</th><th scope="col" className={`${col} font-medium`}>{t('contabilidad.haber')}</th></tr></thead>
        <tbody className="divide-y divide-linea border-y border-linea">{a.apuntes.map((x, i) => (
          <tr key={i}><td className="py-1.5"><Link href={`/e/${empresaId}/contabilidad/mayor?cuenta=${x.cuenta}`} className="rounded font-medium tabular-nums hover:text-principal hover:underline">{x.cuenta}</Link> <span className="break-words text-suave">{x.nombre}</span></td><td className={col}>{x.debe ? importe(x.debe) : ''}</td><td className={col}>{x.haber ? importe(x.haber) : ''}</td></tr>
        ))}</tbody>
        <tfoot><tr className="font-semibold"><th scope="row" className="py-1.5 text-left">{t('contabilidad.total')}</th><td className={col}>{importe(a.apuntes.reduce((s, x) => s + x.debe, 0n))}</td><td className={col}>{importe(a.apuntes.reduce((s, x) => s + x.haber, 0n))}</td></tr></tfoot>
      </table>
    </Panel>
  )
}
