import { BookOpen } from 'lucide-react'
import Link from '@/componentes/enlace'
import { Fechas, Filtros } from '@/componentes/filtros'
import { celda, leerPagina, Paginas, Th, Vacio, type Parametros } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { cx, estiloBoton, Panel } from '@/componentes/ui'
import { listarCuentas, mayor, POR_PAGINA } from '@/modulos/contabilidad/servicio'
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
    return (
      <>
        <Titulo titulo={m.cuenta.nombre} texto={m.cuenta.codigo} ayuda={t('contabilidad.ayudaMayor')}><Link href="?" className={estiloBoton()}>{t('comun.volver')}</Link></Titulo>
        <Panel>
          <div className="flex flex-wrap items-end justify-between gap-4"><Filtros conservar={{ cuenta: p.cuenta }}><Fechas desde={f.desde} hasta={f.hasta} /></Filtros><p className="text-right">{t('contabilidad.saldo')}<strong className="block text-2xl tracking-tight tabular-nums">{euros(m.saldo)}</strong></p></div>
          {!m.filas.length ? <p className="pt-4 text-suave">{t('contabilidad.sinMovimientos')}</p> : (
            <table className="mt-4 w-full">
              <thead><tr><Th>{t('contabilidad.fecha')}</Th><Th className="hidden sm:table-cell">{t('contabilidad.concepto')}</Th><Th derecha>{t('contabilidad.debe')}</Th><Th derecha>{t('contabilidad.haber')}</Th><Th derecha>{t('contabilidad.saldo')}</Th></tr></thead>
              <tbody className="divide-y divide-linea">
                {f.desde && leerPagina(p) === 1 && <tr className="text-suave"><td className={celda} colSpan={2}>{t('contabilidad.saldoAnterior')}</td><td className="hidden sm:table-cell" /><td /><td className={num}>{importe(m.anterior)}</td></tr>}
                {m.filas.map((x, i) => <tr key={i}><td className={cx(celda, 'whitespace-nowrap')}>{fecha(x.fecha)}</td><td className={cx(celda, 'hidden break-words sm:table-cell')}>{x.concepto}</td><td className={num}>{x.debe ? importe(x.debe) : ''}</td><td className={num}>{x.haber ? importe(x.haber) : ''}</td><td className={cx(num, 'font-medium')}>{importe(x.saldo)}</td></tr>)}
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
