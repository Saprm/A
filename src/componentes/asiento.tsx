import { CircleQuestionMark, Copy, Pencil } from 'lucide-react'
import { ASIENTOS_CIERRE } from '@/db/esquema'
import Link from './enlace'
import type { Porque } from '@/modulos/contabilidad/porque'
import type { AsientoLista } from '@/modulos/contabilidad/servicio'
import { euros, importe } from '@/modulos/dinero/calculo'
import { fecha } from '@/modulos/dinero/fechas'
import { t } from '@/textos'
import { CambiarIngreso, Deshacer, EtiquetasApunte, Explicacion } from './asiento-controles'
import { Dialogo } from './dialogo'
import { PildorasEtiquetas } from './etiquetas'
import { Boton, Panel, Pildora } from './ui'

/** Un asiento con sus apuntes y su explicación. */
export function AsientoTabla({ a, empresaId, porque, conDocumento, cambia }: { a: AsientoLista; empresaId: string; porque: Porque; conDocumento?: boolean; /** La persona puede cambiar la contabilidad. */ cambia?: boolean }) {
  const col = 'py-1.5 pl-3 text-right whitespace-nowrap'
  const nombre = t('contabilidad.asiento', { n: a.numero }), mano = a.tipo === 'manual', apertura = a.tipo === 'apertura', cierre = (ASIENTOS_CIERRE as readonly string[]).includes(a.tipo), toca = cambia && !a.cerrado, vivo = mano && !a.anula && !a.anulado
  const origen = ([[a.activoId, `contabilidad/activos/${a.activoId}`, 'contabilidad.verActivo'], [a.prestamoId, `contabilidad/prestamos/${a.prestamoId}`, 'contabilidad.verPrestamo'], [a.reembolsoId, 'compras/devolver', 'contabilidad.verReembolso'], [a.compraId, `compras/gastos/${a.compraId}`, 'contabilidad.verGasto'], [a.documentoId, `ventas/facturas/${a.documentoId}`, 'contabilidad.verFactura']] as const).find(([id]) => id)?.slice(1) as [string, Parameters<typeof t>[0]] | undefined
  const accion = 'inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-principal pulsable hover:bg-tinte'
  return (
    <Panel className="p-4 sm:p-5" aria-label={nombre}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="font-semibold">{nombre}</h3><span className="text-suave tabular-nums">{fecha(a.fecha)}</span><span className="min-w-0 flex-1 basis-40 break-words">{a.concepto}</span>
        {mano && <Pildora tono="neutro">{t(a.anulado ? 'contabilidad.deshecho' : 'contabilidad.aMano')}</Pildora>}
        {apertura && <Pildora tono="neutro">{t(a.anulado ? 'contabilidad.deshecho' : 'contabilidad.esApertura')}</Pildora>}
        {cierre && <Pildora tono="neutro">{t(a.anulado ? 'contabilidad.deshecho' : 'contabilidad.esCierre')}</Pildora>}
        {conDocumento && cierre && a.tipo !== 'cambio_modo' && <Link href={`/e/${empresaId}/contabilidad/cierre?anio=${a.tipo === 'reapertura' ? a.ejercicio - 1 : a.ejercicio}`} className="rounded px-1 font-medium text-principal hover:underline">{t('contabilidad.verCierre')}</Link>}
        {conDocumento && origen && <Link href={`/e/${empresaId}/${origen[0]}`} className="rounded px-1 font-medium text-principal hover:underline">{t(origen[1])}</Link>}
        <Dialogo titulo={t('asientos.titulo')} disparador={<Boton aria-label={`${t('contabilidad.porque')} ${nombre}`} className="px-4"><CircleQuestionMark size={16} aria-hidden />{t('contabilidad.porque')}</Boton>}>
          <Explicacion corto={<p>{porque.que}</p>}>
            <section><h3 className="font-semibold">{t('asientos.cuentas')}</h3>
              <ul className="mt-2 flex flex-col gap-2.5">{porque.cuentas.map((x, i) => (
                <li key={i} className="rounded-xl bg-fondo p-3"><p className="flex flex-wrap items-center gap-2"><strong className="min-w-0 flex-1 font-semibold">{x.cuenta} · {x.nombre}</strong><Pildora tono="neutro">{t(x.debe ? 'asientos.enDebe' : 'asientos.enHaber')} {euros(x.debe || x.haber)}</Pildora></p><p className="mt-1">{x.texto}</p></li>
              ))}</ul>
              {porque.notas.map((n) => <p key={n} className="mt-2.5 text-suave">{n}</p>)}</section>
            <section><h3 className="font-semibold">{t('asientos.despues')}</h3><p className="mt-1">{porque.despues}</p></section>
          </Explicacion>
        </Dialogo>
      </div>
      <table className="mt-2 w-full">
        <thead className="text-sm text-suave"><tr><th scope="col" className="py-1.5 text-left font-medium">{t('contabilidad.cuenta')}</th><th scope="col" className={`${col} font-medium`}>{t('contabilidad.debe')}</th><th scope="col" className={`${col} font-medium`}>{t('contabilidad.haber')}</th></tr></thead>
        <tbody className="divide-y divide-linea border-y border-linea">{a.apuntes.map((x, i) => (
          <tr key={i}><td className="py-1.5"><Link href={`/e/${empresaId}/contabilidad/mayor?cuenta=${x.cuenta}`} className="rounded font-medium tabular-nums hover:text-principal hover:underline">{x.cuenta}</Link> <span className="break-words text-suave">{x.nombre}</span>{toca && /^7/.test(x.cuenta) && (a.tipo === 'factura_emitida' || a.tipo === 'rectificativa') && <CambiarIngreso empresaId={empresaId} asientoId={a.id} cuenta={x.cuenta} nombre={x.nombre} />}{/^[67]/.test(x.cuenta) && <>{cambia && <EtiquetasApunte empresaId={empresaId} apunte={x.id} cuenta={`${x.cuenta} ${x.nombre}`} reparto={x.reparto} />}<PildorasEtiquetas reparto={x.reparto} className="mt-1" /></>}</td><td className={col}>{x.debe ? importe(x.debe) : ''}</td><td className={col}>{x.haber ? importe(x.haber) : ''}</td></tr>
        ))}</tbody>
        <tfoot><tr className="font-semibold"><th scope="row" className="py-1.5 text-left">{t('contabilidad.total')}</th><td className={col}>{importe(a.apuntes.reduce((s, x) => s + x.debe, 0n))}</td><td className={col}>{importe(a.apuntes.reduce((s, x) => s + x.haber, 0n))}</td></tr></tfoot>
      </table>
      {toca && apertura && !a.anula && !a.anulado && <div className="-mx-2 mt-1 flex flex-wrap"><Link href={`/e/${empresaId}/contabilidad/saldos`} className={accion} aria-label={`${t('contabilidad.cambiar')} ${nombre}`}><Pencil size={14} aria-hidden />{t('contabilidad.cambiar')}</Link><Deshacer empresaId={empresaId} id={a.id} nombre={nombre} className={accion} /></div>}
      {cambia && mano && <div className="-mx-2 mt-1 flex flex-wrap">
        {toca && vivo && <Link href={`/e/${empresaId}/contabilidad/asientos/${a.id}`} className={accion} aria-label={`${t('contabilidad.cambiar')} ${nombre}`}><Pencil size={14} aria-hidden />{t('contabilidad.cambiar')}</Link>}
        <Link href={`/e/${empresaId}/contabilidad/asientos/nuevo?de=${a.id}`} className={accion} aria-label={`${t('contabilidad.duplicar')} ${nombre}`}><Copy size={14} aria-hidden />{t('contabilidad.duplicar')}</Link>
        {toca && vivo && <Deshacer empresaId={empresaId} id={a.id} nombre={nombre} className={accion} />}
      </div>}
    </Panel>
  )
}
