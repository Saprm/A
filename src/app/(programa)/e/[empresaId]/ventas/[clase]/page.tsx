import { ClipboardList, Download, Plus } from 'lucide-react'
import Link from '@/componentes/enlace'
import { notFound } from 'next/navigation'
import { Fechas, Filtros, Selector } from '@/componentes/filtros'
import { celda, conFiltros, leerPagina, Paginas, Th, Vacio, type Parametros } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { EstadoDe } from '@/componentes/situacion'
import { cx, estiloBoton, Panel } from '@/componentes/ui'
import { euros } from '@/modulos/dinero/calculo'
import { esFecha, fecha, hoy } from '@/modulos/dinero/fechas'
import { generarCuotas, listarPapeleraPrevios, listarPrevios, ORDENES_PREVIO, POR_PAGINA } from '@/modulos/previos/servicio'
import { claseDeRuta, situacionPrevio, SITUACIONES_PREVIO, textoLimite, type SituacionPrevio } from '@/modulos/previos/tipos'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { Juntar, RecuperarPrevio } from './controles'

type Props = { params: Promise<{ empresaId: string; clase: string }>; searchParams: Promise<Parametros> }

export async function generateMetadata({ params }: Props) {
  const clase = claseDeRuta((await params).clase)
  return { title: clase && t(`clasesSerie.${clase}`) }
}

export default async function Previos({ params, searchParams }: Props) {
  const { empresaId, clase: tramo } = await params
  const clase = claseDeRuta(tramo)
  if (!clase) notFound()
  const p = await searchParams, dia = hoy()
  const { contexto, cambia } = await exigirArea(empresaId, 'ventas')
  const base = `/e/${empresaId}/ventas/${tramo}`
  if (p.papelera === 'si') {
    const filas = await listarPapeleraPrevios(contexto, clase)
    return (
      <div className="entrada flex flex-col gap-5">
        <Titulo titulo={t('ventas.papelera')} texto={t(`clasesSerie.${clase}`)} ayuda={t(`ayudaPrevio.${clase}`)} />
        <Panel>{!filas.length ? <p className="text-suave">{t('comun.sinResultados')}</p> : <ul className="divide-y divide-linea">{filas.map((x) => (
          <li key={x.id} className="flex flex-wrap items-center gap-3 py-2.5"><span className="min-w-0 flex-1 font-medium">{x.codigo && `${x.codigo}, `}{x.cliente ?? t('ventas.sinCliente')}</span><span className="text-suave">{fecha(x.fecha)}</span><span className="tabular-nums">{euros(x.total)}</span>{cambia && <RecuperarPrevio empresaId={empresaId} id={x.id} />}</li>
        ))}</ul>}</Panel>
        <p><Link href={base} className={estiloBoton({ tono: 'discreto' })}>{t('comun.volver')}</Link></p>
      </div>
    )
  }
  const situaciones: readonly SituacionPrevio[] = SITUACIONES_PREVIO[clase]
  const f = {
    clase, q: p.q, situacion: situaciones.find((s) => s === p.situacion), desde: p.desde && esFecha(p.desde) ? p.desde : undefined, hasta: p.hasta && esFecha(p.hasta) ? p.hasta : undefined,
    orden: ORDENES_PREVIO.find((o) => o === p.orden), sentido: p.sentido === 'asc' ? 'asc' as const : 'desc' as const,
  }
  if (clase === 'contrato' && cambia) await generarCuotas(contexto)
  const { filas, cuantos, total } = await listarPrevios(contexto, { ...f, pagina: leerPagina(p) })
  const nuevo = cambia && <Link href={`${base}/nuevo`} className={estiloBoton({ tono: 'principal' })}><Plus size={16} aria-hidden />{t(`nuevoPrevio.${clase}`)}</Link>
  const filtrado = !!(f.q || f.situacion || f.desde || f.hasta), vacio = !cuantos && !filtrado
  const orden = (campo: string, nombre: string) => ({ p, campo, nombre })
  const conLimite = clase !== 'albaran', elegir = clase === 'albaran' && cambia
  const tabla = (
    <table className="mt-2 w-full">
      <thead><tr>
        {elegir && <Th className="w-8"><span className="sr-only">{t('previos.elegir')}</span></Th>}
        <Th ordenar={orden('codigo', t('ventas.codigo'))}>{t('ventas.codigo')}</Th><Th className="hidden sm:table-cell" ordenar={orden('fecha', t('ventas.fecha'))}>{t('ventas.fecha')}</Th><Th className="hidden sm:table-cell" ordenar={orden('cliente', t('ventas.cliente'))}>{t('ventas.cliente')}</Th>
        <Th className="hidden md:table-cell">{t('ventas.estado')}</Th>{conLimite && <Th className="hidden lg:table-cell">{t(clase === 'contrato' ? 'contratos.proxima' : textoLimite(clase))}</Th>}<Th derecha ordenar={orden('total', t('ventas.total'))}>{t('ventas.total')}</Th>
      </tr></thead>
      <tbody className="divide-y divide-linea">{filas.map((x) => {
        const estado = <EstadoDe s={situacionPrevio(x, dia)} />
        return (
          <tr key={x.id} className="relative transition-colors duration-150 hover:bg-tinte/60">
            {elegir && <td className={cx(celda, 'relative z-10')}>{x.estado === 'entregado' && x.tomado !== 'todo' && <input type="checkbox" name="albaran" value={x.id} aria-label={t('previos.elegirUno', { codigo: x.codigo! })} className="block size-5 accent-principal" />}</td>}
            <td className={celda}><Link href={`${base}/${x.id}`} className="font-medium whitespace-nowrap after:absolute after:inset-0">{x.codigo ?? t('ventas.sinNumero')}</Link>
              <span className="block text-sm break-words text-suave sm:hidden">{x.cliente ?? t('ventas.sinCliente')}</span><span className="block text-sm text-suave sm:hidden">{fecha(x.fecha)}</span></td>
            <td className={cx(celda, 'hidden whitespace-nowrap sm:table-cell')}>{fecha(x.fecha)}</td><td className={cx(celda, 'hidden break-words sm:table-cell')}>{x.cliente ?? <span className="text-suave">{t('ventas.sinCliente')}</span>}</td>
            <td className={cx(celda, 'hidden md:table-cell')}>{estado}</td>{conLimite && <td className={cx(celda, 'hidden whitespace-nowrap lg:table-cell')}>{clase === 'contrato' ? x.estado === 'activo' && x.proxima && fecha(x.proxima) : x.fechaLimite && fecha(x.fechaLimite)}</td>}
            <td className={cx(celda, 'text-right whitespace-nowrap')}>{euros(x.total)}<span className="mt-1 block md:hidden">{estado}</span></td>
          </tr>
        )
      })}</tbody>
    </table>
  )
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={t(`clasesSerie.${clase}`)} texto={t(`textoPrevio.${clase}`)} ayuda={t(`ayudaPrevio.${clase}`)}>{!vacio && nuevo}</Titulo>
      {vacio ? <Vacio Icono={ClipboardList} titulo={t(`vacioPrevio.${clase}`)} texto={t(`ayudaPrevio.${clase}`)}>{nuevo}</Vacio> : (
        <Panel>
          <Filtros q={p.q} buscar={t('comun.buscar')} conservar={{ orden: p.orden, sentido: p.sentido }}>
            <Selector nombre="situacion" etiqueta={t('ventas.situacion')} valor={f.situacion} opciones={[['', t('comun.todos')], ...situaciones.map((s): [string, string] => [s, t(`situacionesPrevio.${s}`)])]} />
            <Fechas desde={f.desde} hasta={f.hasta} />
            <a href={`/e/${empresaId}/exportar${conFiltros({ q: f.q, situacion: f.situacion, desde: f.desde, hasta: f.hasta }, { que: tramo })}`} className={estiloBoton()}><Download size={16} aria-hidden />{t('comun.exportar')}</a>
            {filtrado && <Link href={base} className={estiloBoton({ tono: 'discreto' })}>{t('comun.quitarFiltros')}</Link>}
          </Filtros>
          <p className="mt-4 text-sm text-suave tabular-nums">{t('previos.suma')}: <strong className="text-texto">{euros(total)}</strong></p>
          {!filas.length ? <p className="pt-5 text-suave">{t('comun.sinResultados')}</p> : elegir ? <Juntar key={JSON.stringify(p)} empresaId={empresaId}>{tabla}</Juntar> : tabla}
          <Paginas p={p} cuantos={cuantos} porPagina={POR_PAGINA} />
        </Panel>
      )}
      {cambia && <p><Link href="?papelera=si" className={estiloBoton({ tono: 'discreto' })}>{t('ventas.papelera')}</Link></p>}
    </div>
  )
}
