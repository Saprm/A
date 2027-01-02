import { Armchair, BookOpen, Download } from 'lucide-react'
import Link from '@/componentes/enlace'
import { celda, Th, Vacio, type Parametros } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { cx, estiloBoton, Panel, Pildora } from '@/componentes/ui'
import { euros, importe, numero } from '@/modulos/dinero/calculo'
import { fecha, hoy } from '@/modulos/dinero/fechas'
import { porTrimestre, sumarFilas, type FilaLibro } from '@/modulos/libros/calculo'
import { aniosConLibros, libroBienes, libroGastos, libroIngresos, libroProvisiones } from '@/modulos/libros/servicio'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { NuevaProvision, NuevoIngreso, Quitar } from './controles'

export const metadata = { title: t('contabilidad.libros') }

const LIBROS = ['ingresos', 'gastos', 'bienes', 'provisiones'] as const
const TOPE = 200
const num = cx(celda, 'text-right whitespace-nowrap tabular-nums'), oculta = 'max-lg:hidden'

export default async function Libros({ params, searchParams }: { params: Promise<{ empresaId: string }>; searchParams: Promise<Parametros> }) {
  const { empresaId } = await params, p = await searchParams, { contexto, empresa, cambia } = await exigirArea(empresaId, 'contabilidad'), autonomo = empresa.tipo === 'autonomo', actual = Number(hoy().slice(0, 4))
  const anios = [...new Set([actual, ...await aniosConLibros(contexto)])].sort((a, b) => b - a), anio = anios.find((x) => String(x) === p.anio) ?? actual, cuales = LIBROS.filter((x) => autonomo || x !== 'provisiones'), ver = cuales.find((x) => x === p.ver) ?? 'ingresos'
  const nombre = (x: (typeof LIBROS)[number]) => t(autonomo ? `libros.${x}` : x === 'ingresos' ? 'libros.emitidas' : x === 'gastos' ? 'libros.recibidas' : `libros.${x}`), enlace = (k: Record<string, string | number>) => `?${new URLSearchParams(Object.entries({ ver, anio, ...k }).map(([a, b]) => [a, String(b)]))}`
  const base = `/e/${empresaId}`
  return (
    <>
      <Titulo titulo={nombre(ver)} texto={t('libros.texto')} ayuda={t(autonomo ? 'libros.ayuda' : 'libros.ayudaSociedad')}>
        <a href={`${base}/exportar?que=libro-${ver}&anio=${anio}`} className={estiloBoton()} download><Download size={16} aria-hidden />{t('libros.descargar')}</a>
        {cambia && autonomo && ver === 'ingresos' && <NuevoIngreso empresaId={empresaId} hoy={hoy()} />}{cambia && ver === 'provisiones' && <NuevaProvision empresaId={empresaId} hoy={hoy()} />}
      </Titulo>
      <Panel>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <nav aria-label={t('libros.elegir')} className="flex flex-wrap gap-1 rounded-2xl bg-fondo p-1">{cuales.map((x) => <Link key={x} href={enlace({ ver: x })} scroll={false} aria-current={x === ver ? 'page' : undefined} className={cx('flex min-h-9 items-center rounded-xl px-3.5 pulsable', x === ver ? 'bg-panel font-semibold text-principal shadow-sm' : 'text-suave hover:text-texto')}>{nombre(x)}</Link>)}</nav>
          <nav aria-label={t('libros.elegirAnio')} className="flex flex-wrap gap-1">{anios.toReversed().map((x) => <Link key={x} href={enlace({ anio: x })} scroll={false} aria-current={x === anio ? 'page' : undefined} className={cx('flex min-h-9 items-center rounded-full px-3.5 pulsable', x === anio ? 'bg-principal font-semibold text-sobre-principal' : 'text-suave hover:bg-tinte')}>{x}</Link>)}</nav>
        </div>
        {ver === 'bienes' ? <Bienes filas={await libroBienes(contexto, anio)} base={base} anio={anio} /> : ver === 'provisiones' ? <Provisiones filas={await libroProvisiones(contexto, anio)} base={base} anio={anio} empresaId={empresaId} cambia={cambia} />
          : <Anotaciones filas={(ver === 'ingresos' ? await libroIngresos(contexto, anio) : await libroGastos(contexto, anio)).filter((x) => autonomo || /^(ventas|compras)/.test(x.href ?? ''))} ver={ver} anio={anio} base={base} empresaId={empresaId} cambia={cambia} autonomo={autonomo} todas={p.todas === 'si' ? null : enlace({ todas: 'si' })} />}
      </Panel>
    </>
  )
}

const Nada = ({ ver, anio }: { ver: (typeof LIBROS)[number]; anio: number }) => <Vacio Icono={ver === 'bienes' ? Armchair : BookOpen} titulo={t('libros.vacio', { anio })} texto={t(`libros.vacio_${ver}`)} />

function Anotaciones({ filas, ver, anio, base, empresaId, cambia, autonomo, todas }: { /** Enlace para verlas todas. Por defecto, solo las últimas. */ todas: string | null; filas: FilaLibro[]; ver: 'ingresos' | 'gastos'; anio: number; base: string; empresaId: string; cambia: boolean; autonomo: boolean }) {
  if (!filas.length) return <Nada ver={ver} anio={anio} />
  const gasto = ver === 'gastos', total = sumarFilas(filas), conRecargo = total.recargo !== 0n, pie = [...porTrimestre(filas).map((x, i) => [t('libros.trimestre', { n: i + 1 }), x] as const), [t('libros.anual', { anio }), total] as const]
  const columnas = [[t(gasto ? 'libros.registro' : 'libros.numero'), ''], [t('libros.fecha'), 'max-sm:hidden'], [t(gasto ? 'libros.proveedor' : 'libros.de'), ''], [t('libros.concepto'), oculta], [t('libros.base'), 'd max-sm:hidden'], [t('libros.iva'), 'd max-sm:hidden'], ...(conRecargo ? [[t('libros.recargo'), `d ${oculta}`]] : []), [t('libros.retencion'), `d ${oculta}`], [t(!autonomo ? 'contabilidad.total' : gasto ? 'libros.gasto' : 'libros.ingreso'), 'd']] as [string, string][]
  const ultimo = (x: { importe: bigint; base: bigint; cuota: bigint; recargo: bigint; retencion: bigint }) => (autonomo ? x.importe : x.base + x.cuota + x.recargo - x.retencion)
  return (
    <div className="flex flex-col gap-6">
      <table className="w-full"><thead><tr>{columnas.map(([x, k]) => <Th key={x} derecha={k.startsWith('d')} className={k.replace(/^d ?/, '')}>{x}</Th>)}</tr></thead>
        <tbody className="divide-y divide-linea">{(todas ? filas.slice(-TOPE) : filas).map((x) => (
          <tr key={x.id} className="relative transition-colors duration-150 hover:bg-tinte/60">
            <td className={celda}>{x.href ? <Link href={`${base}/${x.href}`} className="font-medium whitespace-nowrap after:absolute after:inset-0">{x.numero}</Link> : <span className="flex items-center gap-1"><span className="font-medium whitespace-nowrap">{x.numero}</span>{x.quitar && cambia && <Quitar empresaId={empresaId} que="ingreso" id={x.id.slice(0, 36)} nombre={x.detalle} />}</span>}{x.suyo && <span className="block text-sm break-all text-suave">{x.suyo}</span>}<span className="block text-sm tabular-nums text-suave sm:hidden">{fecha(x.fecha)}</span></td>
            <td className={cx(celda, 'whitespace-nowrap tabular-nums max-sm:hidden')}>{fecha(x.fecha)}{x.fechaOperacion && x.fechaOperacion !== x.fecha && <span className="block text-sm text-suave">{t('libros.operacion')}: {fecha(x.fechaOperacion)}</span>}</td>
            <td className={celda}><span className="break-words">{x.nombre ?? x.detalle}</span>{x.nif && <span className="block text-sm text-suave">{x.nif}</span>}</td>
            <td className={cx(celda, oculta)}>{t(`conceptosLibro.${x.concepto}`)}{x.nombre && <span className="block text-sm break-words text-suave">{x.detalle}</span>}</td>
            <td className={cx(num, 'max-sm:hidden')}>{importe(x.base)}</td><td className={cx(num, 'max-sm:hidden')}>{x.pct === null ? <span className="text-suave">{t('libros.sinIva')}</span> : <>{importe(x.cuota)}<span className="block text-sm text-suave">{numero(x.pct)} %</span></>}</td>
            {conRecargo && <td className={cx(num, oculta)}>{x.recargo ? importe(x.recargo) : ''}</td>}<td className={cx(num, oculta)}>{x.retencion ? <>{importe(x.retencion)}<span className="block text-sm text-suave">{numero(x.retencionPct!)} %</span></> : ''}</td>
            <td className={cx(num, 'font-medium')}>{importe(ultimo(x))}</td>
          </tr>))}</tbody></table>
      {todas && filas.length > TOPE && <p><Link href={todas} scroll={false} className={estiloBoton()}>{t('libros.verTodas', { n: filas.length })}</Link></p>}
      <section aria-labelledby="totales"><h2 id="totales" className="mb-1 text-lg font-semibold">{t('libros.totales', { anio })}</h2>
        <table className="w-full"><thead><tr><Th>{''}</Th>{(['base', 'iva'] as const).map((x) => <Th key={x} derecha>{t(`libros.${x}`)}</Th>)}<Th derecha className="max-sm:hidden">{t('libros.retencion')}</Th><Th derecha>{columnas.at(-1)![0]}</Th></tr></thead>
          <tbody className="divide-y divide-linea">{pie.map(([k, x], i) => <tr key={k} className={i === 4 ? 'font-semibold' : ''}><th scope="row" className={cx(celda, 'text-left', i < 4 && 'font-normal')}>{k}</th><td className={num}>{importe(x.base)}</td><td className={num}>{importe(x.cuota + x.recargo)}</td><td className={cx(num, 'max-sm:hidden')}>{importe(x.retencion)}</td><td className={num}>{importe(ultimo(x))}</td></tr>)}</tbody></table></section>
    </div>
  )
}

function Bienes({ filas, base, anio }: { filas: Awaited<ReturnType<typeof libroBienes>>; base: string; anio: number }) {
  if (!filas.length) return <Nada ver="bienes" anio={anio} />
  return (
    <ul className="divide-y divide-linea">{filas.map((x) => (
      <li key={x.id} className="relative flex flex-wrap items-start gap-x-6 gap-y-2 rounded-xl px-2 py-3.5 transition-colors hover:bg-tinte/60">
        <div className="min-w-0 flex-1 basis-64"><Link href={`${base}/contabilidad/activos/${x.id}`} className="font-semibold break-words after:absolute after:inset-0">{x.nombre}</Link>{x.bajaFecha && <span className="ml-2"><Pildora tono="neutro">{`${t(x.bajaMotivo === 'venta' ? 'libros.bajaVenta' : 'libros.bajaBaja', { fecha: fecha(x.bajaFecha) })}${x.bajaFactura ? `, ${x.bajaFactura}` : ''}`}</Pildora></span>}
          <p className="text-sm break-words text-suave">{[x.factura && `${t('libros.factura')} ${x.factura}`, x.proveedor, x.nif, `${t('libros.enMarcha')}: ${fecha(x.inicio)}`].filter(Boolean).join(', ')}</p></div>
        <dl className="grid w-full grid-cols-3 gap-x-4 gap-y-1 text-right tabular-nums sm:w-auto sm:grid-cols-5">{([['valor', euros(x.valor)], ['amortizable', euros(x.amortizable)], ['porcentaje', `${numero(Number(x.porcentaje).toFixed(2))} %`], ['cuota', euros(x.cuota)], ['acumulada', euros(x.acumulada)]] as const).map(([k, v]) => <div key={k} className="min-w-20"><dt className="text-sm text-suave">{t(`libros.${k}`)}</dt><dd className="font-medium">{v}</dd></div>)}</dl>
      </li>))}</ul>
  )
}

function Provisiones({ filas, base, anio, empresaId, cambia }: { filas: Awaited<ReturnType<typeof libroProvisiones>>; base: string; anio: number; empresaId: string; cambia: boolean }) {
  if (!filas.length) return <Nada ver="provisiones" anio={anio} />
  return (
    <ul className="divide-y divide-linea">{filas.map((x, i) => (
      <li key={x.id} className="relative flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl px-2 py-3 transition-colors hover:bg-tinte/60">
        <span className="w-6 text-sm text-suave tabular-nums">{i + 1}</span><span className="min-w-0 flex-1 basis-56"><span className="block font-medium break-words">{x.href ? <Link href={`${base}/${x.href}`} className="after:absolute after:inset-0">{x.concepto}</Link> : x.concepto}</span><span className="block text-sm break-words text-suave">{[fecha(x.fecha), x.nombre ?? t('libros.faltaPerceptor'), x.nif, x.factura && `${t('libros.factura')} ${x.factura}`].filter(Boolean).join(', ')}</span></span>
        <Pildora tono="neutro">{t(`libros.${x.clase}`)}</Pildora><span className="font-medium whitespace-nowrap tabular-nums">{euros(x.importe)}</span>{cambia && x.clase === 'provision' && <Quitar empresaId={empresaId} que="provision" id={x.id} nombre={x.concepto} />}
      </li>))}</ul>
  )
}
