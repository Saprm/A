import { Copy, Download, Lock } from 'lucide-react'
import Link from '@/componentes/enlace'
import { notFound } from 'next/navigation'
import { ConAsiento } from '@/componentes/con-asiento'
import { Desglose, Persona, TablaLineas } from '@/componentes/documento'
import { Anotacion } from '@/componentes/anotacion'
import { AsientoTabla } from '@/componentes/asiento'
import { Dato } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { Estado } from '@/componentes/situacion'
import { VieneDe } from '@/componentes/enlaces'
import { Aviso, cx, estiloBoton, Panel, Pildora } from '@/componentes/ui'
import type { Contexto } from '@/db/conexion'
import { explicar } from '@/modulos/contabilidad/porque'
import { asientosDeDocumento, datosPorque } from '@/modulos/contabilidad/servicio'
import { aEuros, euros, paraEditar } from '@/modulos/dinero/calculo'
import { fecha, hoy } from '@/modulos/dinero/fechas'
import { puedeTodo, puedeVer } from '@/modulos/permisos/calculo'
import { anotacionDe } from '@/modulos/libros/servicio'
import { exigirArea, exigirId } from '@/modulos/sesion/servicio'
import { textoFalta } from '@/modulos/ventas/faltas'
import { situacion } from '@/modulos/ventas/calculo'
import { obtenerFactura, type Factura } from '@/modulos/ventas/servicio'
import { admiteUbl } from '@/modulos/ventas/ubl'
import { fechaHora, t } from '@/textos'
import { AnularCobro, Cobrar, Corregir } from '../controles'
import { ListaEnvios, prepararEnvio } from '../../enviar/envios'
import { Editor } from '../editor'
import { Electronica } from '../electronica'
import { aEditar, paraEditor, preparar } from '../preparar'

export const metadata = { title: t('ventas.titulo') }

export default async function PaginaFactura({ params, searchParams }: { params: Promise<{ empresaId: string; facturaId: string }>; searchParams: Promise<{ emitida?: string; recordar?: string }> }) {
  const { empresaId, facturaId } = await params
  const { contexto, cambia, rol, empresa } = await exigirArea(empresaId, 'ventas')
  const f = await obtenerFactura(contexto, exigirId(facturaId))
  if (!f || f.eliminadoEn) notFound()
  if (f.estado === 'borrador' && cambia) {
    const { series, impuestos } = await preparar(contexto, f.clase, f.serieId)
    return (
      <div className="entrada flex flex-col gap-5">
        <Titulo titulo={f.original ? t('rectificar.borrador', { codigo: f.original.codigo }) : t(f.clase === 'simplificada' ? 'ventas.borradorTique' : 'ventas.borrador')} texto={t(f.original ? 'rectificar.borradorTexto' : 'ventas.borradorTexto')} ayuda={t('ventas.ayuda')} />
        <VieneDe origenes={f.origenes} empresaId={empresaId} aviso />
        <Editor clase={f.clase} fechaImpuestos={f.original?.fecha} empresaId={empresaId} id={f.id} cliente={f.contacto && { ...paraEditor(f.contacto), ...(f.original ? { nombre: f.cliente?.razonSocial ?? '', recargo: f.conRecargo } : {}) }} series={series} impuestos={impuestos} administra={puedeTodo(rol, 'ajustes')}
          faltas={f.faltas.map((cual) => ({ cual, texto: textoFalta(cual, f) }))}
          inicial={aEditar(f)} />
      </div>
    )
  }
  return <Ficha f={f} empresaId={empresaId} contexto={contexto} cambia={cambia} contable={puedeVer(rol, 'contabilidad')} apunta={puedeTodo(rol, 'contabilidad')} simple={empresa.modo === 'simplificada'} recien={(await searchParams).emitida === 'si'} recordando={(await searchParams).recordar === 'si'} administra={puedeTodo(rol, 'ajustes')} />
}

async function Ficha({ f, empresaId, contexto, cambia, contable, apunta, simple, recien, recordando, administra }: { /** Contabilidad simplificada: su anotación en el libro en vez del asiento. */ simple: boolean; /** Puede cambiar la contabilidad. */ apunta: boolean; f: Factura; recordando: boolean; administra: boolean; empresaId: string; contexto: Contexto; cambia: boolean; contable: boolean; recien: boolean }) {
  const dia = hoy(), s = situacion(f, dia)
  const anotado = contable && simple && f.estado === 'emitida' ? await anotacionDe(contexto, 'venta', f.id) : []
  const [asientos, datos] = contable && !simple && f.estado === 'emitida' ? await Promise.all([asientosDeDocumento(contexto, f.id), datosPorque(contexto, [f.id])]) : [[], null]
  const base = `/e/${empresaId}/ventas/facturas`, corrige = f.clase === 'rectificativa', debe = f.pendiente < 0n ? -f.pendiente : f.pendiente
  const envio = f.estado === 'emitida' && cambia ? await prepararEnvio(contexto, { de: 'factura', doc: f }, `${base}/${f.id}`, administra, recordando) : null
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={f.codigo ? t(f.clase === 'factura' ? 'ventas.factura' : `pdf.${f.clase}`, { codigo: f.codigo }) : t('ventas.borrador')} ayuda={t('ventas.ayuda')}>
        {cambia && !corrige && <Link href={`${base}/nueva?de=${f.id}`} className={estiloBoton()}><Copy size={16} aria-hidden />{t('ventas.duplicar')}</Link>}
        <a href={`${base}/${f.id}/pdf`} className={estiloBoton()} download><Download size={16} aria-hidden />{t('ventas.descargar')}</a>
        {envio?.boton}
        {cambia && f.estado === 'emitida' && !corrige && <Corregir empresaId={empresaId} id={f.id} codigo={f.codigo!} />}
        {cambia && f.estado === 'emitida' && !corrige && <Cobrar empresaId={empresaId} id={f.id} hoy={dia} alReves={f.pendiente < 0n} pendiente={euros(debe)} sugerido={debe ? paraEditar(aEuros(debe), 2) : ''} />}
      </Titulo>
      {recien && !f.cobros.length && <Aviso tono="correcto">{f.original ? t('rectificar.emitida', { codigo: f.codigo!, original: f.original.codigo }) : t(f.clase === 'simplificada' ? 'ventas.emitidaTique' : 'ventas.emitida', { codigo: f.codigo! })}</Aviso>}
      {f.pendiente < 0n && <Aviso tono="aviso">{t('devoluciones.aviso', { importe: euros(debe) })}</Aviso>}
      <ConAsiento titulo={simple ? t('libros.anotacion') : undefined} asiento={anotado.length > 0 ? <Anotacion filas={anotado} libro="ingresos" empresaId={empresaId} /> : asientos.length > 0 && asientos.map((a) => <AsientoTabla key={a.id} a={a} empresaId={empresaId} porque={explicar(a, datos!.get(f.id)!)} cambia={apunta} />)} principal={<>
          <Panel>
            <dl className="grid gap-4 sm:grid-cols-3">
              <Dato nombre={t('ventas.cliente')}>{f.cliente ? <Persona p={f.cliente} /> : t('ventas.sinIdentificar')}</Dato><Dato nombre={t('ventas.fecha')}>{fecha(f.fecha)}</Dato><Dato nombre={t('ventas.formaPago')}>{t(`formasPago.${f.formaPago}`)}</Dato>
              {f.original && <><Dato nombre={t('rectificar.corrige')}><Link href={`${base}/${f.original.id}`} className="font-semibold text-principal underline">{f.original.codigo}</Link></Dato><Dato nombre={t('rectificar.motivoCorto')}>{t(`motivos.${f.motivo!}`)}</Dato></>}
              {f.origenes.length > 0 && <Dato nombre={t('previos.vieneDe')}><VieneDe origenes={f.origenes} empresaId={empresaId} /></Dato>}
              {f.fechaOperacion && <Dato nombre={t('ventas.fechaOperacion')}>{fecha(f.fechaOperacion)}</Dato>}{f.notas && <Dato nombre={t('ventas.notas')}>{f.notas}</Dato>}
            </dl>
            <TablaLineas lineas={f.lineas} />
          </Panel>
        </>}>
          <section className="rounded-panel bg-principal p-5 text-sobre-principal">
            <div className="flex items-center justify-between gap-3"><h2>{t(corrige ? 'ventas.totalCorregido' : 'ventas.totalPagar')}</h2><Estado s={s} /></div>
            <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{euros(f.total)}</p>
            {f.rectificado !== 0n && <p className="mt-2 text-sm tabular-nums">{t('rectificar.queda', { importe: euros(f.total + f.rectificado) })}</p>}
            {f.estado === 'emitida' && !corrige && <p className="mt-2 text-sm tabular-nums">{t(f.pendiente < 0n ? 'situaciones.devolver' : 'ventas.pendiente')}: <strong>{euros(debe)}</strong></p>}
          </section>
          <Panel>
            <Desglose d={f} />
            {f.vencimientos.length > 0 && !corrige && <><h3 className="mt-4 mb-1 font-semibold">{t('ventas.vencimientos')}</h3>
              <ul className="tabular-nums">{f.vencimientos.map((v, i) => <li key={i} className="flex justify-between gap-4 py-0.5"><span>{fecha(v.fecha)}</span><span className={v.pendiente ? '' : 'text-suave'}>{v.pendiente ? euros(v.pendiente) : t(corrige || f.rectificado ? 'rectificar.nada' : 'situaciones.cobrada')}</span></li>)}</ul></>}
          </Panel>
          {f.rectificativas.length > 0 && <Panel>
            <h2 className="mb-1 text-lg font-semibold">{t('rectificar.hechas')}</h2>
            <ul className="divide-y divide-linea">{f.rectificativas.map((x) => <li key={x.id}><Link href={`${base}/${x.id}`} className="flex items-center gap-3 py-2.5 transition-colors hover:text-principal"><span className="min-w-0 flex-1"><span className="block font-medium">{x.codigo ?? t('rectificar.enBorrador')}</span><span className="text-sm text-suave">{fecha(x.fecha)}, {t(`motivos.${x.motivo!}`).toLowerCase().replace('iva', 'IVA')}</span></span><span className="tabular-nums">{euros(x.total)}</span></Link></li>)}</ul>
            {cambia && f.pendiente <= 0n && f.total + f.rectificado === 0n && f.rectificativas.some((x) => x.estado === 'emitida' && ['error', 'impuesto', 'datos'].includes(x.motivo!)) && <Link href={`${base}/nueva?de=${f.id}`} className={estiloBoton()}><Copy size={16} aria-hidden />{t('rectificar.otraBien')}</Link>}
          </Panel>}
          {f.estado === 'emitida' && !corrige && <Panel>
            <h2 className="mb-1 text-lg font-semibold">{t('cobros.titulo')}</h2>
            {!f.cobros.length && <p className="text-suave">{t('cobros.ninguno')}</p>}
            <ul className="divide-y divide-linea">{f.cobros.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center gap-3 py-2.5"><span className="min-w-0 flex-1"><span className={cx('block font-medium tabular-nums', k.anuladoEn && 'text-suave line-through')}>{euros(k.importe)}</span><span className="text-sm text-suave">{k.importe < 0n && `${t('devoluciones.una')}, `}{fecha(k.fecha)}, {t(`medios.${k.medio}`)}</span></span>
                {k.anuladoEn ? <Pildora tono="aviso">{t('cobros.anulado')}</Pildora> : cambia && <AnularCobro empresaId={empresaId} id={k.id} alReves={k.importe < 0n} importe={euros(k.importe < 0n ? -k.importe : k.importe)} />}</li>
            ))}</ul>
          </Panel>}
          {envio && <ListaEnvios hechos={envio.hechos} />}
          {admiteUbl(f) && <Electronica url={`${base}/${f.id}/electronica`} codigo={f.codigo!} />}
          {f.emitidaEn && <p className="flex items-start gap-2 text-sm text-suave"><Lock size={15} className="mt-0.5 shrink-0" aria-hidden />{t('ventas.fija', { fecha: fechaHora(f.emitidaEn) })}</p>}
      </ConAsiento>
    </div>
  )
}
