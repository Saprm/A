import { Download, FileText, Plus, ReceiptText } from 'lucide-react'
import Link from '@/componentes/enlace'
import { Fechas, Filtros, Selector } from '@/componentes/filtros'
import { celda, conFiltros, leerPagina, Paginas, Th, Vacio, type Parametros } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { Estado } from '@/componentes/situacion'
import { cx, estiloBoton, Panel } from '@/componentes/ui'
import { euros } from '@/modulos/dinero/calculo'
import { esFecha, fecha, hoy } from '@/modulos/dinero/fechas'
import { generarCuotas } from '@/modulos/previos/servicio'
import { exigirArea } from '@/modulos/sesion/servicio'
import { situacion } from '@/modulos/ventas/calculo'
import { listarFacturas, listarPapelera, ORDENES, POR_PAGINA } from '@/modulos/ventas/servicio'
import { CLASES_FACTURA, SITUACIONES } from '@/modulos/ventas/tipos'
import { t } from '@/textos'
import { RecuperarBorrador } from './controles'

export const metadata = { title: t('ventas.titulo') }

export default async function Facturas({ params, searchParams }: { params: Promise<{ empresaId: string }>; searchParams: Promise<Parametros> }) {
  const { empresaId } = await params
  const p = await searchParams
  const { contexto, cambia } = await exigirArea(empresaId, 'ventas')
  const base = `/e/${empresaId}/ventas/facturas`, dia = hoy()
  if (p.papelera === 'si') {
    const filas = await listarPapelera(contexto)
    return (
      <div className="entrada flex flex-col gap-5">
        <Titulo titulo={t('ventas.papelera')} ayuda={t('ventas.ayuda')} />
        <Panel>{!filas.length ? <p className="text-suave">{t('comun.sinResultados')}</p> : <ul className="divide-y divide-linea">{filas.map((x) => (
          <li key={x.id} className="flex flex-wrap items-center gap-3 py-2.5"><span className="min-w-0 flex-1 font-medium">{x.cliente ?? t('ventas.sinCliente')}</span><span className="text-suave">{fecha(x.fecha)}</span><span className="tabular-nums">{euros(x.total)}</span>{cambia && <RecuperarBorrador empresaId={empresaId} id={x.id} />}</li>
        ))}</ul>}</Panel>
        <p><Link href={base} className={estiloBoton({ tono: 'discreto' })}>{t('comun.volver')}</Link></p>
      </div>
    )
  }
  const f = {
    q: p.q, clase: CLASES_FACTURA.find((c) => c === p.clase), situacion: SITUACIONES.find((s) => s === p.situacion), desde: p.desde && esFecha(p.desde) ? p.desde : undefined, hasta: p.hasta && esFecha(p.hasta) ? p.hasta : undefined,
    orden: ORDENES.find((o) => o === p.orden), sentido: p.sentido === 'asc' ? 'asc' as const : 'desc' as const,
  }
  if (cambia) await generarCuotas(contexto)
  const { filas, cuantos, total, pendiente } = await listarFacturas(contexto, { ...f, pagina: leerPagina(p) })
  const tique = cambia && <Link href={`${base}/nueva?tipo=tique`} className={estiloBoton()}><ReceiptText size={16} aria-hidden />{t('ventas.nuevoTique')}</Link>
  const nueva = cambia && <Link href={`${base}/nueva`} className={estiloBoton({ tono: 'principal' })}><Plus size={16} aria-hidden />{t('ventas.nueva')}</Link>
  const filtrado = !!(f.q || f.situacion || f.clase || f.desde || f.hasta)
  const vacio = !cuantos && !filtrado
  const orden = (campo: string, nombre: string) => ({ p, campo, nombre })
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={t('ventas.titulo')} texto={t('ventas.texto')} ayuda={t('ventas.ayuda')}>{!vacio && <>{tique}{nueva}</>}</Titulo>
      {vacio ? <Vacio Icono={FileText} titulo={t('ventas.vacio')} texto={t('ventas.vacioTexto')}>{nueva}{tique}</Vacio> : (
        <Panel>
          <Filtros q={p.q} buscar={t('comun.buscar')} conservar={{ orden: p.orden, sentido: p.sentido }}>
            <Selector nombre="clase" etiqueta={t('ventas.clase')} valor={f.clase} opciones={[['', t('comun.todos')], ...CLASES_FACTURA.map((c): [string, string] => [c, t(`clasesSerie.${c}`)])]} />
            <Selector nombre="situacion" etiqueta={t('ventas.situacion')} valor={f.situacion} opciones={[['', t('comun.todos')], ...SITUACIONES.map((s): [string, string] => [s, t(`situaciones.${s}`)])]} />
            <Fechas desde={f.desde} hasta={f.hasta} />
            <a href={`/e/${empresaId}/exportar${conFiltros({ q: f.q, clase: f.clase, situacion: f.situacion, desde: f.desde, hasta: f.hasta }, { que: 'facturas' })}`} className={estiloBoton()}><Download size={16} aria-hidden />{t('comun.exportar')}</a>
            {filtrado && <Link href={base} className={estiloBoton({ tono: 'discreto' })}>{t('comun.quitarFiltros')}</Link>}
          </Filtros>
          <p className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-suave tabular-nums"><span>{t('ventas.sumaTotal')}: <strong className="text-texto">{euros(total)}</strong></span><span>{t('ventas.sumaPendiente')}: <strong className="text-texto">{euros(pendiente)}</strong></span></p>
          {!filas.length ? <p className="pt-5 text-suave">{t('comun.sinResultados')}</p> : (
            <table className="mt-2 w-full">
              <thead><tr>
                <Th ordenar={orden('codigo', t('ventas.codigo'))}>{t('ventas.codigo')}</Th><Th className="hidden sm:table-cell" ordenar={orden('fecha', t('ventas.fecha'))}>{t('ventas.fecha')}</Th><Th className="hidden sm:table-cell" ordenar={orden('cliente', t('ventas.cliente'))}>{t('ventas.cliente')}</Th>
                <Th className="hidden md:table-cell">{t('ventas.estado')}</Th><Th className="hidden lg:table-cell">{t('ventas.vence')}</Th><Th derecha ordenar={orden('total', t('ventas.total'))}>{t('ventas.total')}</Th><Th derecha className="hidden md:table-cell" ordenar={orden('pendiente', t('ventas.pendiente'))}>{t('ventas.pendiente')}</Th>
              </tr></thead>
              <tbody className="divide-y divide-linea">{filas.map((x) => {
                const s = situacion(x, dia)
                return (
                  <tr key={x.id} className="relative transition-colors duration-150 hover:bg-tinte/60">
                    <td className={celda}><Link href={`${base}/${x.id}`} className="font-medium whitespace-nowrap after:absolute after:inset-0">{x.codigo ?? t('ventas.sinNumero')}</Link>
                      <span className="block text-sm break-words text-suave sm:hidden">{x.cliente ?? t('ventas.sinCliente')}</span><span className="block text-sm text-suave sm:hidden">{fecha(x.fecha)}</span></td>
                    <td className={cx(celda, 'hidden whitespace-nowrap sm:table-cell')}>{fecha(x.fecha)}</td><td className={cx(celda, 'hidden break-words sm:table-cell')}>{x.cliente ?? <span className="text-suave">{t('ventas.sinCliente')}</span>}</td>
                    <td className={cx(celda, 'hidden md:table-cell')}><Estado s={s} /></td><td className={cx(celda, 'hidden whitespace-nowrap lg:table-cell')}>{x.pendiente > 0n && x.vence && fecha(x.vence)}</td>
                    <td className={cx(celda, 'text-right whitespace-nowrap')}>{euros(x.total)}<span className="mt-1 block md:hidden"><Estado s={s} /></span></td><td className={cx(celda, 'hidden text-right whitespace-nowrap md:table-cell', !x.pendiente && 'text-suave')}>{x.estado === 'emitida' && x.clase !== 'rectificativa' && euros(x.pendiente)}</td>
                  </tr>
                )
              })}</tbody>
            </table>
          )}
          <Paginas p={p} cuantos={cuantos} porPagina={POR_PAGINA} />
        </Panel>
      )}
      {cambia && <p><Link href="?papelera=si" className={estiloBoton({ tono: 'discreto' })}>{t('ventas.papelera')}</Link></p>}
    </div>
  )
}
