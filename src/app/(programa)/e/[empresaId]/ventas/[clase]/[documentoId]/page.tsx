import { Copy, Download } from 'lucide-react'
import Link from '@/componentes/enlace'
import { notFound } from 'next/navigation'
import { Desglose, Persona, TablaLineas } from '@/componentes/documento'
import { VieneDe } from '@/componentes/enlaces'
import { Dato } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { EstadoDe } from '@/componentes/situacion'
import { Aviso, estiloBoton, Panel } from '@/componentes/ui'
import { euros, numero } from '@/modulos/dinero/calculo'
import { fecha, hoy } from '@/modulos/dinero/fechas'
import { puedeTodo } from '@/modulos/permisos/calculo'
import { obtenerPrevio } from '@/modulos/previos/servicio'
import { enUnaLinea } from '@/modulos/contactos/tipos'
import { obtenerContacto } from '@/modulos/contactos/servicio'
import { claseDeRuta, RUTA_PREVIO, situacionPrevio, textoLimite, type EstadoPrevio } from '@/modulos/previos/tipos'
import { exigirArea, exigirId } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { Editor } from '../../facturas/editor'
import { aEditar, paraEditor, preparar } from '../../facturas/preparar'
import { ListaEnvios, prepararEnvio } from '../../enviar/envios'
import { CambiarEstado, Pasar, Renovar } from '../controles'

type Props = { params: Promise<{ empresaId: string; clase: string; documentoId: string }>; searchParams: Promise<{ listo?: string }> }

export async function generateMetadata({ params }: Props) {
  const clase = claseDeRuta((await params).clase)
  return { title: clase && t(`clasesSerie.${clase}`) }
}

export default async function PaginaPrevio({ params, searchParams }: Props) {
  const { empresaId, clase: tramo, documentoId } = await params
  const clase = claseDeRuta(tramo)
  if (!clase) notFound()
  const { contexto, cambia, rol } = await exigirArea(empresaId, 'ventas')
  const d = await obtenerPrevio(contexto, exigirId(documentoId))
  if (!d || d.eliminadoEn || d.clase !== clase) notFound()
  const contrato = clase === 'contrato', nombre = `${t(`clases.${clase}`)} ${d.codigo ?? ''}`.trim(), ayuda = t(`ayudaPrevio.${clase}`), dia = hoy()
  if (d.estado === 'borrador' && cambia) {
    const [{ series, impuestos }, contacto] = await Promise.all([preparar(contexto, clase, d.serieId), d.contactoId ? obtenerContacto(contexto, d.contactoId) : null])
    return (
      <div className="entrada flex flex-col gap-5">
        <Titulo titulo={t('previos.borradorDe', { nombre })} texto={t('previos.borradorTexto')} ayuda={ayuda} />
        <VieneDe origenes={d.origenes} empresaId={empresaId} aviso />
        <Editor clase={clase} empresaId={empresaId} id={d.id} cliente={contacto && paraEditor(contacto)} series={d.codigo ? series.filter((s) => s.id === d.serieId) : series} impuestos={impuestos} administra={puedeTodo(rol, 'ajustes')}
          faltas={d.faltas.map((cual) => ({ cual, texto: t(`faltas.${cual}`) }))} inicial={aEditar({ ...d, fechaOperacion: null })} />
      </div>
    )
  }
  const base = `/e/${empresaId}/ventas`, recien = (await searchParams).listo === 'si'
  const paso = (e: EstadoPrevio): [EstadoPrevio, string] => [e, t(e === 'borrador' ? 'pasosPrevio.borrador' : d.estado === 'cancelado' ? 'pasosPrevio.confirmado' : e === 'activo' || e === 'pausado' ? `pasosPrevio.${e}` : e === 'enviado' ? 'pasosPrevio.enviado' : `pasosPrevio.${e as 'aceptado' | 'rechazado' | 'cancelado'}`)]
  // Con otro documento hecho a partir de él, solo se ofrece lo que aún se puede hacer
  const pasos = d.pasos.filter((e) => (contrato || (e === 'borrador' ? !d.derivados.length : e === 'cancelado' || e === 'confirmado' || d.tomado === 'nada')))
  const parte = d.servido === 'parte' || d.facturado === 'parte' || d.tomado === 'parte'
  // Artículos 11 y 13 del RD 1619/2012
  const facturarAntes = clase === 'albaran' && d.estado === 'entregado' && d.facturado !== 'todo'
  const limite = `16/${String((Number(d.fecha.slice(5, 7)) % 12) + 1).padStart(2, '0')}/${Number(d.fecha.slice(0, 4)) + (d.fecha.slice(5, 7) === '12' ? 1 : 0)}`
  const envio = cambia && d.estado !== 'borrador' ? await prepararEnvio(contexto, { de: 'previo', doc: d }, `${base}/${tramo}/${d.id}`, puedeTodo(rol, 'ajustes')) : null
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={nombre} ayuda={ayuda}>
        {cambia && <Link href={`${base}/${tramo}/nuevo?de=${d.id}`} className={estiloBoton()}><Copy size={16} aria-hidden />{t('ventas.duplicar')}</Link>}
        {clase === 'albaran' && <a href={`${base}/${tramo}/${d.id}/pdf?precios=no`} className={estiloBoton()} download><Download size={16} aria-hidden />{t('previos.sinPrecios')}</a>}
        <a href={`${base}/${tramo}/${d.id}/pdf`} className={estiloBoton()} download><Download size={16} aria-hidden />{t('ventas.descargar')}</a>
        {envio?.boton}
        {cambia && d.destinos.length > 0 && <Pasar empresaId={empresaId} id={d.id} destinos={[...d.destinos]} />}
      </Titulo>
      {recien && (contrato || !d.derivados.length) && <Aviso tono="correcto">{t(`listoPrevio.${clase}`, { codigo: d.codigo! })}</Aviso>}
      <div className="grid items-start gap-5 lg:grid-cols-3">
        <Panel className="min-w-0 lg:col-span-2">
          <dl className="grid gap-4 sm:grid-cols-3">
            <Dato nombre={t('ventas.cliente')}>{d.cliente && <Persona p={d.cliente} />}</Dato><Dato nombre={t(contrato ? 'contratos.primera' : 'ventas.fecha')}>{fecha(d.fecha)}</Dato>
            {contrato && <><Dato nombre={t('contratos.cada')}>{t(`periodos.m${d.cadaMeses as 1}`)}</Dato><Dato nombre={t('contratos.proxima')}>{d.proxima ? fecha(d.proxima) : t(d.estado === 'pausado' ? 'contratos.enPausa' : 'contratos.noQuedan')}</Dato></>}
            {clase !== 'albaran' && <Dato nombre={t(textoLimite(clase))}>{d.fechaLimite && fecha(d.fechaLimite)}</Dato>}
            {d.entrega && <Dato nombre={t('ficha.entrega')}><strong className="block font-medium">{d.entrega.nombre}</strong>{enUnaLinea(d.entrega)}</Dato>}
            {d.origenes.length > 0 && <Dato nombre={t('previos.vieneDe')}><VieneDe origenes={d.origenes} empresaId={empresaId} /></Dato>}
            <Dato nombre={t('ventas.formaPago')}>{t(`formasPago.${d.formaPago}`)}</Dato>{d.notas && <Dato nombre={t('ventas.notas')}>{d.notas}</Dato>}
          </dl>
          <TablaLineas lineas={d.lineas} nota={parte ? (l) => (clase === 'pedido' ? t('previos.entregadoDe', { n: numero(l.servido), de: numero(l.cantidad) }) : t('previos.facturadoDe', { n: numero(l.facturado), de: numero(l.cantidad) })) : undefined} />
        </Panel>
        <div className="flex min-w-0 flex-col gap-5">
          <section className="rounded-panel bg-principal p-5 text-sobre-principal">
            <div className="flex items-center justify-between gap-3"><h2>{t(contrato ? 'contratos.cadaFactura' : 'ventas.totalPagar')}</h2><EstadoDe s={situacionPrevio(d, dia)} /></div>
            <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{euros(d.total)}</p>
            {d.facturado === 'parte' && <p className="mt-2 text-sm">{t('previos.facturadoParte')}</p>}
          </section>
          {facturarAntes && <Aviso tono="aviso">{t(d.contacto?.tipo === 'particular' ? 'previos.facturarParticular' : 'previos.facturarAntes', { fecha: limite })}</Aviso>}
          <Panel><Desglose d={d} /></Panel>
          {d.derivados.length > 0 && <Panel>
            <h2 className="mb-1 text-lg font-semibold">{t(contrato ? 'contratos.facturas' : 'previos.derivados')}</h2>
            <ul className="divide-y divide-linea">{d.derivados.map((x) => <li key={x.id}><Link href={`${base}/${x.clase === 'factura' ? 'facturas' : RUTA_PREVIO[x.clase]}/${x.id}`} className="flex items-center gap-3 py-2.5 transition-colors hover:text-principal"><span className="min-w-0 flex-1"><span className="block font-medium">{t(`clases.${x.clase}`)} {x.codigo ?? t('previos.enBorrador')}</span><span className="text-sm text-suave">{fecha(x.fecha)}</span></span><span className="tabular-nums">{euros(x.total)}</span></Link></li>)}</ul>
          </Panel>}
          {envio && <ListaEnvios hechos={envio.hechos} />}
          {cambia && pasos.length > 0 && <Panel><h2 className="mb-3 text-lg font-semibold">{t(`preguntaPrevio.${clase}`)}</h2><CambiarEstado empresaId={empresaId} id={d.id} pasos={pasos.map(paso)} />{contrato && <div className="mt-2.5"><Renovar empresaId={empresaId} id={d.id} fin={d.fechaLimite ?? ''} /></div>}</Panel>}
        </div>
      </div>
    </div>
  )
}
