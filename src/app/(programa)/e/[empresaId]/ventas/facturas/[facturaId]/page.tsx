import { Copy, Download, Lock } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AsientoTabla } from '@/componentes/asiento'
import { Dato } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { Estado } from '@/componentes/situacion'
import { Aviso, cx, estiloBoton, Panel, Pildora } from '@/componentes/ui'
import type { Contexto } from '@/db/conexion'
import { explicar } from '@/modulos/contabilidad/porque'
import { asientosDeDocumento, datosPorque } from '@/modulos/contabilidad/servicio'
import { euros, importe, numero, paraEditar, aEuros } from '@/modulos/dinero/calculo'
import { fecha, hoy } from '@/modulos/dinero/fechas'
import { puedeTodo, puedeVer } from '@/modulos/permisos/calculo'
import { exigirArea, exigirId } from '@/modulos/sesion/servicio'
import { PAISES } from '@/modulos/paises'
import { textoFalta } from '@/modulos/ventas/faltas'
import { situacion } from '@/modulos/ventas/calculo'
import { obtenerFactura, type Factura } from '@/modulos/ventas/servicio'
import { descuentosDe } from '@/modulos/ventas/textos'
import type { Fiscal } from '@/modulos/ventas/tipos'
import { fechaHora, t } from '@/textos'
import { AnularCobro, Cobrar, Corregir } from '../controles'
import { Editor } from '../editor'
import { paraEditor, preparar } from '../preparar'

export const metadata = { title: t('ventas.titulo') }

export default async function PaginaFactura({ params, searchParams }: { params: Promise<{ empresaId: string; facturaId: string }>; searchParams: Promise<{ emitida?: string }> }) {
  const { empresaId, facturaId } = await params
  const { contexto, cambia, rol } = await exigirArea(empresaId, 'ventas')
  const f = await obtenerFactura(contexto, exigirId(facturaId))
  if (!f || f.eliminadoEn) notFound()
  if (f.estado === 'borrador' && cambia) {
    const { series, impuestos } = await preparar(contexto, f.clase, f.serieId)
    return (
      <div className="entrada flex flex-col gap-5">
        <Titulo titulo={f.original ? t('rectificar.borrador', { codigo: f.original.codigo }) : t(f.clase === 'simplificada' ? 'ventas.borradorTique' : 'ventas.borrador')} texto={t(f.original ? 'rectificar.borradorTexto' : 'ventas.borradorTexto')} ayuda={t('ventas.ayuda')} />
        <Editor clase={f.clase} fechaImpuestos={f.original?.fecha} empresaId={empresaId} id={f.id} cliente={f.contacto && { ...paraEditor(f.contacto), ...(f.original ? { nombre: f.cliente?.razonSocial ?? '', recargo: f.conRecargo } : {}) }} series={series} impuestos={impuestos} administra={puedeTodo(rol, 'ajustes')}
          faltas={f.faltas.map((cual) => ({ cual, texto: textoFalta(cual, f) }))}
          inicial={{
            contactoId: f.contactoId, serieId: f.serieId, fecha: f.fecha, fechaOperacion: f.fechaOperacion, descuento: Number(f.descuento) ? paraEditar(f.descuento) : '', tipoDescuento: f.tipoDescuento, preciosConIva: f.preciosConIva, retencion: f.retencion, formaPago: f.formaPago,
            plazos: f.plazos.map((p) => ({ ...p, pct: paraEditar(p.pct) })), notas: f.notas ?? '',
            lineas: f.lineas.map((l) => ({ productoId: l.productoId, tipo: l.tipo, concepto: l.concepto, cantidad: paraEditar(l.cantidad), precio: paraEditar(l.precio, 2), descuento: Number(l.descuento) ? paraEditar(l.descuento) : '', tipoDescuento: l.tipoDescuento, iva: l.iva })),
          }} />
      </div>
    )
  }
  return <Ficha f={f} empresaId={empresaId} contexto={contexto} cambia={cambia} contable={puedeVer(rol, 'contabilidad')} recien={(await searchParams).emitida === 'si'} />
}

const Persona = ({ p }: { p: Fiscal }) => <>{p.razonSocial}<span className="block text-suave">{p.nif}</span><span className="block text-suave">{[p.direccion, `${p.codigoPostal ?? ''} ${p.municipio ?? ''}`.trim(), p.pais && p.pais !== 'ES' ? PAISES[p.pais] : null].filter(Boolean).join(', ')}</span></>

async function Ficha({ f, empresaId, contexto, cambia, contable, recien }: { f: Factura; empresaId: string; contexto: Contexto; cambia: boolean; contable: boolean; recien: boolean }) {
  const dia = hoy(), s = situacion(f, dia)
  const [asientos, datos] = contable && f.estado === 'emitida' ? await Promise.all([asientosDeDocumento(contexto, f.id), datosPorque(contexto, [f.id])]) : [[], null]
  const base = `/e/${empresaId}/ventas/facturas`, corrige = f.clase === 'rectificativa', debe = f.pendiente < 0n ? -f.pendiente : f.pendiente
  const celdas = 'py-2 pl-3 text-right first:pl-0 first:text-left align-top'
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={f.codigo ? t(f.clase === 'factura' ? 'ventas.factura' : `pdf.${f.clase}`, { codigo: f.codigo }) : t('ventas.borrador')} ayuda={t('ventas.ayuda')}>
        {cambia && !corrige && <Link href={`${base}/nueva?de=${f.id}`} className={estiloBoton()}><Copy size={16} aria-hidden />{t('ventas.duplicar')}</Link>}
        <a href={`${base}/${f.id}/pdf`} className={estiloBoton()} download><Download size={16} aria-hidden />{t('ventas.descargar')}</a>
        {cambia && f.estado === 'emitida' && !corrige && <Corregir empresaId={empresaId} id={f.id} codigo={f.codigo!} />}
        {cambia && f.estado === 'emitida' && !corrige && <Cobrar empresaId={empresaId} id={f.id} hoy={dia} alReves={f.pendiente < 0n} pendiente={euros(debe)} sugerido={debe ? paraEditar(aEuros(debe), 2) : ''} />}
      </Titulo>
      {recien && !f.cobros.length && <Aviso tono="correcto">{f.original ? t('rectificar.emitida', { codigo: f.codigo!, original: f.original.codigo }) : t(f.clase === 'simplificada' ? 'ventas.emitidaTique' : 'ventas.emitida', { codigo: f.codigo! })}</Aviso>}
      {f.pendiente < 0n && <Aviso tono="aviso">{t('devoluciones.aviso', { importe: euros(debe) })}</Aviso>}
      <div className="grid items-start gap-5 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-2">
          <Panel>
            <dl className="grid gap-4 sm:grid-cols-3">
              <Dato nombre={t('ventas.cliente')}>{f.cliente ? <Persona p={f.cliente} /> : t('ventas.sinIdentificar')}</Dato><Dato nombre={t('ventas.fecha')}>{fecha(f.fecha)}</Dato><Dato nombre={t('ventas.formaPago')}>{t(`formasPago.${f.formaPago}`)}</Dato>
              {f.original && <><Dato nombre={t('rectificar.corrige')}><Link href={`${base}/${f.original.id}`} className="font-semibold text-principal underline">{f.original.codigo}</Link></Dato><Dato nombre={t('rectificar.motivoCorto')}>{t(`motivos.${f.motivo!}`)}</Dato></>}
              {f.fechaOperacion && <Dato nombre={t('ventas.fechaOperacion')}>{fecha(f.fechaOperacion)}</Dato>}{f.notas && <Dato nombre={t('ventas.notas')}>{f.notas}</Dato>}
            </dl>
            <div className="mt-5 overflow-x-auto" tabIndex={0} role="region" aria-label={t('ventas.lineas')}>
              <table className="w-full">
                <thead className="text-sm text-suave"><tr>{[t('ventas.concepto'), t('ventas.cantidad'), t('ventas.precio'), t('ventas.descuento'), t('ventas.iva'), t('ventas.importe')].map((x, i) => <th key={x} scope="col" className={cx(celdas, i > 0 && i < 5 && 'max-sm:hidden', 'border-b border-linea font-medium whitespace-nowrap')}>{x}</th>)}</tr></thead>
                <tbody className="divide-y divide-linea">{f.lineas.map((l) => <tr key={l.id}><td className={cx(celdas, 'break-words whitespace-pre-line sm:min-w-40')}>{l.concepto}<span className="block text-sm text-suave sm:hidden">{t(Number(l.descuento) ? 'ventas.detalleDto' : 'ventas.detalle', { cantidad: numero(l.cantidad), precio: numero(l.precio, 2), dto: numero(l.descuento), iva: numero(l.ivaPct) })}</span></td><td className={cx(celdas, 'max-sm:hidden')}>{numero(l.cantidad)}</td><td className={cx(celdas, 'max-sm:hidden')}>{numero(l.precio, 2)}</td><td className={cx(celdas, 'max-sm:hidden')}>{Number(l.descuento) ? `${numero(l.descuento)} %` : ''}</td><td className={cx(celdas, 'whitespace-nowrap max-sm:hidden')}>{numero(l.ivaPct)} %</td><td className={celdas}>{importe(l.importe)}</td></tr>)}</tbody>
              </table>
            </div>
          </Panel>
          {asientos.length > 0 && (
            <section aria-labelledby="titulo-asientos" className="flex flex-col gap-3">
              <h2 id="titulo-asientos" className="text-lg font-semibold">{t('ventas.asientos')}</h2>
              {asientos.map((a) => <AsientoTabla key={a.id} a={a} empresaId={empresaId} porque={explicar(a, datos!.get(f.id)!)} />)}
            </section>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <section className="rounded-panel bg-principal p-5 text-sobre-principal">
            <div className="flex items-center justify-between gap-3"><h2>{t(corrige ? 'ventas.totalCorregido' : 'ventas.totalPagar')}</h2><Estado s={s} /></div>
            <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{euros(f.total)}</p>
            {f.rectificado !== 0n && <p className="mt-2 text-sm tabular-nums">{t('rectificar.queda', { importe: euros(f.total + f.rectificado) })}</p>}
            {f.estado === 'emitida' && !corrige && <p className="mt-2 text-sm tabular-nums">{t(f.pendiente < 0n ? 'situaciones.devolver' : 'ventas.pendiente')}: <strong>{euros(debe)}</strong></p>}
          </section>
          <Panel>
            <dl className="flex flex-col gap-1.5 tabular-nums">{([
              ...descuentosDe(f), ...f.desglose.flatMap((g) => [[t('ventas.baseDe', { iva: g.nombre }), BigInt(g.base)], ...(g.mencion ? [] : [[g.nombre, BigInt(g.cuota)]]), ...(g.recargo ? [[t('ventas.recargo', { pct: numero(g.recargoPct!) }), BigInt(g.recargo)]] : [])]), ...(f.cuotaRetencion ? [[t('ventas.retencionDe', { pct: numero(f.retencionPct) }), -f.cuotaRetencion]] : []),
            ] as [string, bigint][]).map(([k, v], i) => <div key={i} className="flex justify-between gap-4"><dt className="text-suave">{k}</dt><dd>{euros(v)}</dd></div>)}</dl>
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
          {f.emitidaEn && <p className="flex items-start gap-2 text-sm text-suave"><Lock size={15} className="mt-0.5 shrink-0" aria-hidden />{t('ventas.fija', { fecha: fechaHora(f.emitidaEn) })}</p>}
        </div>
      </div>
    </div>
  )
}
