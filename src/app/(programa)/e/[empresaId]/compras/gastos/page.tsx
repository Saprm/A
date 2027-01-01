import { Car, Download, Plus, Receipt, ReceiptText, ScanLine } from 'lucide-react'
import Link from '@/componentes/enlace'
import { Fechas, Filtros, Selector } from '@/componentes/filtros'
import { celda, conFiltros, leerPagina, Paginas, Th, Vacio, type Parametros } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { EstadoCompra } from '@/componentes/situacion'
import { cx, estiloBoton, Panel } from '@/componentes/ui'
import { situacionCompra } from '@/modulos/compras/calculo'
import { listarGastos, listarPapeleraGastos, ORDENES, POR_PAGINA } from '@/modulos/compras/servicio'
import { CLASES_COMPRA, SITUACIONES_COMPRA } from '@/modulos/compras/tipos'
import { euros } from '@/modulos/dinero/calculo'
import { esFecha, fecha, hoy } from '@/modulos/dinero/fechas'
import { generarRecurrentes } from '@/modulos/recurrentes/servicio'
import { exigirGastos } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { RecuperarGasto } from './controles'

export const metadata = { title: t('compras.gastos') }

export default async function Gastos({ params, searchParams }: { params: Promise<{ empresaId: string }>; searchParams: Promise<Parametros> }) {
  const { empresaId } = await params
  const p = await searchParams
  const { contexto, cambia, todo } = await exigirGastos(empresaId)
  if (todo) await generarRecurrentes(contexto)
  const base = `/e/${empresaId}/compras/gastos`, dia = hoy()
  if (p.papelera === 'si') {
    const filas = await listarPapeleraGastos(contexto)
    return (
      <div className="entrada flex flex-col gap-5">
        <Titulo titulo={t('comun.papelera')} ayuda={t('compras.ayuda')} />
        <Panel>{!filas.length ? <p className="text-suave">{t('comun.sinResultados')}</p> : <ul className="divide-y divide-linea">{filas.map((x) => (
          <li key={x.id} className="flex flex-wrap items-center gap-3 py-2.5"><span className="min-w-0 flex-1 font-medium">{x.proveedor ?? t('compras.sinProveedor')} {x.numero}</span><span className="text-suave">{fecha(x.fecha)}</span><span className="tabular-nums">{euros(x.total)}</span>{cambia && <RecuperarGasto empresaId={empresaId} id={x.id} />}</li>
        ))}</ul>}</Panel>
        <p><Link href={base} className={estiloBoton({ tono: 'discreto' })}>{t('comun.volver')}</Link></p>
      </div>
    )
  }
  const f = {
    q: p.q, clase: CLASES_COMPRA.find((c) => c === p.clase), situacion: SITUACIONES_COMPRA.find((s) => s === p.situacion), desde: p.desde && esFecha(p.desde) ? p.desde : undefined, hasta: p.hasta && esFecha(p.hasta) ? p.hasta : undefined,
    orden: ORDENES.find((o) => o === p.orden), sentido: p.sentido === 'asc' ? 'asc' as const : 'desc' as const,
  }
  const { filas, cuantos, total, pendiente } = await listarGastos(contexto, { ...f, pagina: leerPagina(p) })
  const tique = cambia && <Link href={`${base}/nuevo?tipo=tique`} className={estiloBoton()}><ReceiptText size={16} aria-hidden />{t('compras.nuevoTique')}</Link>
  const viaje = cambia && <Link href={`${base}/nuevo?tipo=desplazamiento`} className={estiloBoton()}><Car size={16} aria-hidden />{t('menu.nuevoDesplazamiento')}</Link>
  const nuevo = cambia && <Link href={`${base}/nuevo`} className={estiloBoton({ tono: 'principal' })}><Plus size={16} aria-hidden />{t('compras.nuevo')}</Link>
  const escanear = cambia && <Link href={`/e/${empresaId}/compras/escaner`} className={estiloBoton()}><ScanLine size={16} aria-hidden />{t('menu.escanear')}</Link>
  const filtrado = !!(f.q || f.situacion || f.clase || f.desde || f.hasta), vacio = !cuantos && !filtrado
  const orden = (campo: string, nombre: string) => ({ p, campo, nombre })
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={t('compras.gastos')} texto={t('compras.texto')} ayuda={t('compras.ayuda')}>{!vacio && <>{viaje}{tique}{nuevo}</>}</Titulo>
      {vacio ? <Vacio Icono={Receipt} titulo={t('compras.vacio')} texto={t('compras.vacioTexto')}>{nuevo}{tique}{escanear}{viaje}</Vacio> : (
        <Panel>
          <Filtros q={p.q} buscar={t('comun.buscar')} conservar={{ orden: p.orden, sentido: p.sentido }}>
            <Selector nombre="clase" etiqueta={t('ventas.clase')} valor={f.clase} opciones={[['', t('comun.todos')], ...CLASES_COMPRA.map((c): [string, string] => [c, t(`clasesCompra.${c}`)])]} />
            <Selector nombre="situacion" etiqueta={t('ventas.situacion')} valor={f.situacion} opciones={[['', t('comun.todos')], ...SITUACIONES_COMPRA.map((s): [string, string] => [s, t(`situacionesCompra.${s}`)])]} />
            <Fechas desde={f.desde} hasta={f.hasta} />
            <a href={`/e/${empresaId}/exportar${conFiltros({ q: f.q, clase: f.clase, situacion: f.situacion, desde: f.desde, hasta: f.hasta }, { que: 'gastos' })}`} className={estiloBoton()}><Download size={16} aria-hidden />{t('comun.exportar')}</a>
            {filtrado && <Link href={base} className={estiloBoton({ tono: 'discreto' })}>{t('comun.quitarFiltros')}</Link>}
          </Filtros>
          <p className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-suave tabular-nums"><span>{t('compras.sumaTotal')}: <strong className="text-texto">{euros(total)}</strong></span><span>{t('compras.sumaPendiente')}: <strong className="text-texto">{euros(pendiente)}</strong></span></p>
          {!filas.length ? <p className="pt-5 text-suave">{t('comun.sinResultados')}</p> : (
            <table className="mt-2 w-full">
              <thead><tr>
                <Th ordenar={orden('proveedor', t('compras.proveedor'))}>{t('compras.proveedor')}</Th><Th className="hidden lg:table-cell" ordenar={orden('codigo', t('compras.registro'))}>{t('compras.registro')}</Th><Th className="hidden sm:table-cell" ordenar={orden('fecha', t('ventas.fecha'))}>{t('ventas.fecha')}</Th>
                <Th className="hidden md:table-cell">{t('ventas.estado')}</Th><Th className="hidden lg:table-cell" ordenar={orden('vence', t('ventas.vence'))}>{t('ventas.vence')}</Th><Th derecha ordenar={orden('total', t('ventas.total'))}>{t('ventas.total')}</Th><Th derecha className="hidden md:table-cell" ordenar={orden('pendiente', t('ventas.pendiente'))}>{t('ventas.pendiente')}</Th>
              </tr></thead>
              <tbody className="divide-y divide-linea">{filas.map((x) => {
                const s = situacionCompra(x, dia)
                return (
                  <tr key={x.id} className="relative transition-colors duration-150 hover:bg-tinte/60">
                    <td className={celda}><Link href={`${base}/${x.id}`} className="font-medium break-words after:absolute after:inset-0">{x.proveedor ?? t('compras.sinProveedor')}</Link>{x.clase === 'desplazamiento' && <span className="block text-sm text-suave">{t('clasesCompra.desplazamiento')}</span>}{x.numero && <span className="block text-sm break-all text-suave">{x.numero}</span>}<span className="block text-sm text-suave sm:hidden">{fecha(x.fecha)}</span></td>
                    <td className={cx(celda, 'hidden whitespace-nowrap lg:table-cell')}>{x.codigo}</td><td className={cx(celda, 'hidden whitespace-nowrap sm:table-cell')}>{fecha(x.fecha)}</td>
                    <td className={cx(celda, 'hidden md:table-cell')}><EstadoCompra s={s} /></td><td className={cx(celda, 'hidden whitespace-nowrap lg:table-cell')}>{x.pendiente > 0n && x.vence && fecha(x.vence)}</td>
                    <td className={cx(celda, 'text-right whitespace-nowrap')}>{euros(x.total)}<span className="mt-1 block md:hidden"><EstadoCompra s={s} /></span></td><td className={cx(celda, 'hidden text-right whitespace-nowrap md:table-cell', !x.pendiente && 'text-suave')}>{x.estado === 'confirmado' && euros(x.pendiente)}</td>
                  </tr>
                )
              })}</tbody>
            </table>
          )}
          <Paginas p={p} cuantos={cuantos} porPagina={POR_PAGINA} />
        </Panel>
      )}
      {cambia && <p><Link href="?papelera=si" className={estiloBoton({ tono: 'discreto' })}>{t('comun.papelera')}</Link></p>}
    </div>
  )
}
