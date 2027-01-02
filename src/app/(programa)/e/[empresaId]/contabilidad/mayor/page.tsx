import { BookOpen, Columns2, Rows3 } from 'lucide-react'
import Link from '@/componentes/enlace'
import { Fechas, Filtros } from '@/componentes/filtros'
import { celda, conFiltros, leerPagina, Paginas, Th, Vacio, type Parametros } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { cx, estiloBoton, Panel } from '@/componentes/ui'
import { listarCuentas, mayor, POR_PAGINA, type LineaMayor } from '@/modulos/contabilidad/servicio'
import { euros, importe } from '@/modulos/dinero/calculo'
import { esFecha, fecha } from '@/modulos/dinero/fechas'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

export const metadata = { title: t('contabilidad.mayor') }

const num = cx(celda, 'text-right whitespace-nowrap')

export default async function Mayor({ params, searchParams }: { params: Promise<{ empresaId: string }>; searchParams: Promise<Parametros> }) {
  const { empresaId } = await params
  const p = await searchParams
  const { contexto } = await exigirArea(empresaId, 'contabilidad')
  const f = { desde: p.desde && esFecha(p.desde) ? p.desde : undefined, hasta: p.hasta && esFecha(p.hasta) ? p.hasta : undefined }
  const m = p.cuenta ? await mayor(contexto, p.cuenta, { ...f, pagina: leerPagina(p) }) : null
  if (m) {
    const enT = p.vista === 't', asientos = `/e/${empresaId}/contabilidad/asientos`
    return (
      <>
        <Titulo titulo={m.cuenta.nombre} texto={m.cuenta.codigo} ayuda={t('contabilidad.ayudaMayor')}><Link href="?" className={estiloBoton()}>{t('comun.volver')}</Link></Titulo>
        <Panel>
          <div className="flex flex-wrap items-end justify-between gap-4"><Filtros conservar={{ cuenta: p.cuenta, vista: p.vista }}><Fechas desde={f.desde} hasta={f.hasta} /></Filtros><p className="sm:text-right">{t('contabilidad.saldo')}<strong className="block text-2xl tracking-tight tabular-nums">{euros(m.saldo)}</strong></p></div>
          {m.filas.length > 0 && <Link href={conFiltros(p, { vista: enT ? undefined : 't' })} scroll={false} className={cx(estiloBoton(), 'mt-4')}>{enT ? <Rows3 size={16} aria-hidden /> : <Columns2 size={16} aria-hidden />}{t(enT ? 'contabilidad.verTabla' : 'contabilidad.verT')}</Link>}
          {!m.filas.length ? <p className="pt-4 text-suave">{t('contabilidad.sinMovimientos')}</p> : enT ? <EnT m={m} asientos={asientos} anterior={!!f.desde} /> : (
            <table className="mt-4 w-full animate-aparecer">
              <thead><tr><Th>{t('contabilidad.fecha')}</Th><Th className="hidden sm:table-cell">{t('contabilidad.concepto')}</Th><Th derecha>{t('contabilidad.debe')}</Th><Th derecha>{t('contabilidad.haber')}</Th><Th derecha>{t('contabilidad.saldo')}</Th></tr></thead>
              <tbody className="divide-y divide-linea">
                {f.desde && leerPagina(p) === 1 && <tr className="text-suave"><td className={celda} colSpan={2}>{t('contabilidad.saldoAnterior')}</td><td className="hidden sm:table-cell" /><td /><td className={num}>{importe(m.anterior)}</td></tr>}
                {m.filas.map((x, i) => <tr key={i} className="relative transition-colors duration-150 hover:bg-tinte/60"><td className={cx(celda, 'whitespace-nowrap')}><Link href={`${asientos}/${x.asientoId}`} aria-label={t('contabilidad.asientoDel', { n: x.numero, fecha: fecha(x.fecha) })} className="after:absolute after:inset-0">{fecha(x.fecha)}</Link></td><td className={cx(celda, 'hidden break-words sm:table-cell')}>{x.concepto}</td><td className={num}>{x.debe ? importe(x.debe) : ''}</td><td className={num}>{x.haber ? importe(x.haber) : ''}</td><td className={cx(num, 'font-medium')}>{importe(x.saldo)}</td></tr>)}
              </tbody>
              <tfoot><tr className="border-t border-linea font-semibold"><th scope="row" className={cx(celda, 'text-left')}>{t('contabilidad.sumas')}</th><td className="hidden sm:table-cell" /><td className={num}>{importe(m.debe)}</td><td className={num}>{importe(m.haber)}</td><td className={num}>{importe(m.saldo)}</td></tr></tfoot>
            </table>
          )}
          <Paginas p={p} cuantos={m.cuantos} porPagina={POR_PAGINA} />
        </Panel>
      </>
    )
  }
  const cuentas = await listarCuentas(contexto, { q: p.q, soloConMovimientos: true })
  const debe = cuentas.reduce((s, x) => s + x.debe, 0n), haber = cuentas.reduce((s, x) => s + x.haber, 0n)
  return (
    <>
      <Titulo titulo={t('contabilidad.mayor')} texto={t('contabilidad.mayorTexto')} ayuda={t('contabilidad.ayudaMayor')} />
      {!cuentas.length && !p.q ? <Vacio Icono={BookOpen} titulo={t('contabilidad.sinCuentas')} texto={t('contabilidad.vacioTexto')} /> : (
        <Panel>
          <Filtros q={p.q} buscar={t('cuentas.buscar')} />
          <table className="mt-4 w-full">
            <thead><tr><Th>{t('contabilidad.cuenta')}</Th><Th derecha className="hidden sm:table-cell">{t('contabilidad.debe')}</Th><Th derecha className="hidden sm:table-cell">{t('contabilidad.haber')}</Th><Th derecha>{t('contabilidad.saldo')}</Th></tr></thead>
            <tbody className="divide-y divide-linea">{cuentas.map((x) => (
              <tr key={x.codigo} className="relative transition-colors duration-150 hover:bg-tinte/60"><td className={celda}><Link href={`?cuenta=${x.codigo}`} className="font-medium after:absolute after:inset-0">{x.codigo}</Link> <span className="break-words text-suave">{x.nombre}</span></td><td className={cx(num, 'hidden sm:table-cell')}>{importe(x.debe)}</td><td className={cx(num, 'hidden sm:table-cell')}>{importe(x.haber)}</td><td className={cx(num, 'font-medium')}>{importe(x.debe - x.haber)}</td></tr>
            ))}</tbody>
            {!p.q && <tfoot><tr className="border-t border-linea font-semibold"><th scope="row" className={cx(celda, 'text-left')}>{t('contabilidad.sumas')}</th><td className={cx(num, 'hidden sm:table-cell')}>{importe(debe)}</td><td className={cx(num, 'hidden sm:table-cell')}>{importe(haber)}</td><td className={num}>{importe(debe - haber)}</td></tr></tfoot>}
          </table>
        </Panel>
      )}
    </>
  )
}

/** La cuenta como se dibuja en clase: lo del Debe a un lado y lo del Haber al otro. */
function EnT({ m, asientos, anterior }: { m: NonNullable<Awaited<ReturnType<typeof mayor>>>; asientos: string; anterior: boolean }) {
  const lado = (k: 'debe' | 'haber', previo: bigint) => {
    const filas: LineaMayor[] = m.filas.filter((x) => x[k]), suma = m[k] + previo
    return <section aria-label={t(`contabilidad.${k}`)} className={cx('flex min-w-0 flex-col py-2', k === 'debe' ? 'pr-3 sm:pr-5' : 'border-l-2 border-texto pl-3 sm:pl-5')}>
      <ul className="flex-1">
        {previo > 0n && <li className="flex flex-wrap justify-between gap-x-3 py-1.5 text-suave"><span>{t('contabilidad.saldoAnterior')}</span><span className="ml-auto tabular-nums">{importe(previo)}</span></li>}
        {filas.map((x, i) => <li key={i}><Link href={`${asientos}/${x.asientoId}`} className="flex flex-wrap justify-between gap-x-1 rounded-lg py-1.5 max-sm:text-sm sm:gap-x-3 transition-colors hover:text-principal"><span className="min-w-0"><span className="tabular-nums">{fecha(x.fecha)}</span><span className="block text-sm break-words text-suave max-sm:hidden">{x.concepto}</span></span><span className="ml-auto font-medium tabular-nums">{importe(x[k])}</span></Link></li>)}
      </ul>
      <p className="mt-2 flex justify-between gap-3 border-t border-linea pt-2 font-semibold"><span className="max-sm:hidden">{t('contabilidad.sumas')}</span><span className="ml-auto tabular-nums">{importe(suma)}</span></p>
    </section>
  }
  return (
    <div className="mt-4 animate-aparecer">
      <div className="grid grid-cols-2 border-b-2 border-texto pb-2 font-semibold"><span>{t('contabilidad.debe')}</span><span className="text-right">{t('contabilidad.haber')}</span></div>
      <div className="grid grid-cols-2">{lado('debe', anterior && m.anterior > 0n ? m.anterior : 0n)}{lado('haber', anterior && m.anterior < 0n ? -m.anterior : 0n)}</div>
      <p className="mt-3 text-suave">{t(m.saldo > 0n ? 'contabilidad.saldoDebe' : m.saldo < 0n ? 'contabilidad.saldoHaber' : 'contabilidad.saldoCero', { importe: euros(m.saldo < 0n ? -m.saldo : m.saldo) })}</p>
    </div>
  )
}
