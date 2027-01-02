import { ChevronDown, CircleCheck } from 'lucide-react'
import Link from '@/componentes/enlace'
import { Filtros } from '@/componentes/filtros'
import { celda, conFiltros, Th, type Parametros } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { cx, estiloEntrada, Panel } from '@/componentes/ui'
import type { Contexto } from '@/db/conexion'
import { balance, resultado, sumasSaldos, type LineaInforme } from '@/modulos/contabilidad/informes'
import { importe } from '@/modulos/dinero/calculo'
import { esFecha, fecha, hoy } from '@/modulos/dinero/fechas'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t, type ClaveTexto } from '@/textos'

export const metadata = { title: t('contabilidad.balances') }

const VISTAS = ['situacion', 'resultado', 'sumas'] as const
type Datos = { contexto: Contexto; base: string; hasta: string; desde: string }

export default async function Balances({ params, searchParams }: { params: Promise<{ empresaId: string }>; searchParams: Promise<Parametros> }) {
  const { empresaId } = await params, p = await searchParams
  const { contexto } = await exigirArea(empresaId, 'contabilidad')
  const ver = VISTAS.find((x) => x === p.ver) ?? 'situacion', hasta = p.hasta && esFecha(p.hasta) ? p.hasta : hoy(), enero = `${hasta.slice(0, 4)}-01-01`
  const desde = p.desde && esFecha(p.desde) && p.desde <= hasta ? p.desde : enero, d = { contexto, base: `/e/${empresaId}/contabilidad/mayor`, hasta, desde }
  return (
    <>
      <Titulo titulo={t(`balances.${ver}`)} texto={t(`balances.${ver}Texto`)} ayuda={t(`balances.${ver}Ayuda`)} />
      <Panel>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <nav aria-label={t('balances.elegir')} className="flex flex-wrap gap-1 rounded-2xl bg-fondo p-1">{VISTAS.map((x) => <Link key={x} href={conFiltros(p, { ver: x })} scroll={false} aria-current={x === ver ? 'page' : undefined} className={cx('flex min-h-9 items-center rounded-xl px-3.5 pulsable', x === ver ? 'bg-panel font-semibold text-principal shadow-sm' : 'text-suave hover:text-texto')}>{t(`balances.${x}`)}</Link>)}</nav>
          <Filtros conservar={{ ver: p.ver }}>{([...(ver === 'sumas' ? [['desde', desde]] : []), ['hasta', hasta]] as [string, string][]).map(([k, v]) => <label key={k} className="text-sm text-suave">{t(k === 'desde' ? 'comun.desde' : ver === 'situacion' ? 'balances.dia' : 'comun.hasta')}<input type="date" name={k} defaultValue={v} className={cx(estiloEntrada, 'mt-1 w-auto')} /></label>)}</Filtros>
        </div>
        {ver === 'situacion' ? <Situacion {...d} /> : ver === 'resultado' ? <Resultado {...d} /> : <Sumas {...d} />}
      </Panel>
    </>
  )
}

// En el móvil, el año anterior va debajo del actual para que quepan los nombres
const rejilla = 'grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 sm:grid-cols-[minmax(0,1fr)_8rem_8rem] sm:gap-4', cifra = 'text-right tabular-nums whitespace-nowrap', previa = 'text-suave max-sm:text-xs max-sm:font-normal', dos = 'flex flex-col sm:contents'
const Cabecera = ({ ahora, antes }: { ahora: string; antes: string }) => <div className={cx(rejilla, 'mt-5 border-b border-linea pb-2 text-sm text-suave')}><span /><span className={dos}><span className={cx(cifra, 'font-medium text-texto')}>{ahora}</span><span className={cx(cifra, previa)}>{antes}</span></span></div>

/** Cada línea se abre y enseña las cuentas que la forman. */
function Lineas({ lineas, d, sufijo }: { lineas: LineaInforme[]; d: Datos; /** Fechas para el enlace a los movimientos de cada cuenta. */ sufijo: string }) {
  return <ul>{lineas.map((l) => {
    const estilo = l.nivel === 0 ? 'mt-2 rounded-xl bg-tinte px-3 py-2.5 font-semibold first:mt-0' : l.nivel === 1 ? 'mt-2 border-b border-linea px-3 py-2 font-semibold' : l.nivel === 2 ? 'px-3 py-1.5 sm:pl-6' : 'py-1.5 pr-3 pl-6 text-suave sm:pl-10'
    const cifras = <span className={dos}><span className={cifra}>{importe(l.ahora)}</span><span className={cx(cifra, previa)}>{importe(l.antes)}</span></span>, nombre = t(`modelos.${l.id}` as ClaveTexto), cuentas = l.cuentas.filter((x) => x.codigo)
    return <li key={l.id}>{!cuentas.length ? <div className={cx(rejilla, estilo)}><span className="min-w-0 break-words">{nombre}</span>{cifras}</div> : (
      <details className="group">
        <summary className={cx(rejilla, estilo, 'list-none rounded-xl transition-colors hover:bg-tinte/60')}><span className="flex min-w-0 items-baseline gap-1.5"><span className="min-w-0 break-words">{nombre}</span><ChevronDown size={13} className="shrink-0 self-center text-suave transition-transform duration-200 group-open:rotate-180" aria-hidden /></span>{cifras}</summary>
        <ul className="mb-1.5 rounded-xl bg-fondo py-1">{cuentas.map((x) => <li key={x.codigo} className={cx(rejilla, 'px-3 py-1 text-sm sm:pl-10')}><Link href={`${d.base}?cuenta=${x.codigo}${sufijo}`} className="min-w-0 rounded break-words hover:text-principal hover:underline"><span className="tabular-nums">{x.codigo}</span> {x.nombre}</Link><span className={dos}><span className={cifra}>{importe(x.ahora)}</span><span className={cx(cifra, previa)}>{importe(x.antes)}</span></span></li>)}</ul>
      </details>
    )}</li>
  })}</ul>
}

async function Situacion(d: Datos) {
  const b = await balance(d.contexto, d.hasta), total = (x: LineaInforme[]) => x[0]!.ahora
  return <>
    <Cabecera ahora={fecha(b.dia)} antes={fecha(b.antes)} />
    <div className="flex flex-col gap-4"><Lineas lineas={b.activo} d={d} sufijo={`&hasta=${d.hasta}`} /><Lineas lineas={b.pasivo} d={d} sufijo={`&hasta=${d.hasta}`} /></div>
    {total(b.activo) === total(b.pasivo) && <p className="mt-4 flex items-center gap-2 font-medium text-correcto"><CircleCheck size={17} aria-hidden />{t('balances.cuadra')}</p>}
  </>
}

async function Resultado(d: Datos) {
  const r = await resultado(d.contexto, d.hasta)
  return <><Cabecera ahora={fecha(r.hasta)} antes={fecha(r.hastaAntes)} /><Lineas lineas={r.lineas} d={d} sufijo={`&desde=${r.desde}&hasta=${r.hasta}`} /></>
}

async function Sumas(d: Datos) {
  const filas = await sumasSaldos(d.contexto, d.desde, d.hasta), suma = (k: 'debe' | 'haber' | 'saldo') => filas.reduce((s, x) => s + x[k], 0n), num = cx(celda, 'text-right whitespace-nowrap')
  if (!filas.length) return <p className="mt-4 text-suave">{t('contabilidad.sinMovimientos')}</p>
  return (
    <table className="mt-5 w-full">
      <thead><tr><Th>{t('contabilidad.cuenta')}</Th><Th derecha>{t('contabilidad.debe')}</Th><Th derecha>{t('contabilidad.haber')}</Th><Th derecha className="max-sm:hidden">{t('contabilidad.saldo')}</Th></tr></thead>
      <tbody className="divide-y divide-linea">{filas.map((x) => (
        <tr key={x.codigo} className="relative transition-colors duration-150 hover:bg-tinte/60"><td className={celda}><Link href={`${d.base}?cuenta=${x.codigo}&desde=${d.desde}&hasta=${d.hasta}`} className="font-medium tabular-nums after:absolute after:inset-0">{x.codigo}</Link> <span className="break-words text-suave">{x.nombre}</span><span className="block text-sm sm:hidden">{t('contabilidad.saldo')} {importe(x.saldo)}</span></td><td className={num}>{importe(x.debe)}</td><td className={num}>{importe(x.haber)}</td><td className={cx(num, 'font-medium max-sm:hidden')}>{importe(x.saldo)}</td></tr>
      ))}</tbody>
      <tfoot><tr className="border-t border-linea font-semibold"><th scope="row" className={cx(celda, 'text-left')}>{t('contabilidad.sumas')}</th><td className={num}>{importe(suma('debe'))}</td><td className={num}>{importe(suma('haber'))}</td><td className={cx(num, 'max-sm:hidden')}>{importe(suma('saldo'))}</td></tr></tfoot>
    </table>
  )
}
