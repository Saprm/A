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
import { situacion } from '@/modulos/ventas/calculo'
import { obtenerFactura, type Factura } from '@/modulos/ventas/servicio'
import { descuentosDe } from '@/modulos/ventas/textos'
import type { Fiscal } from '@/modulos/ventas/tipos'
import { fechaHora, t } from '@/textos'
import { AnularCobro, Cobrar } from '../controles'
import { Editor } from '../editor'
import { preparar } from '../preparar'

export const metadata = { title: t('ventas.titulo') }

export default async function PaginaFactura({ params, searchParams }: { params: Promise<{ empresaId: string; facturaId: string }>; searchParams: Promise<{ emitida?: string }> }) {
  const { empresaId, facturaId } = await params
  const { contexto, cambia, rol } = await exigirArea(empresaId, 'ventas')
  const f = await obtenerFactura(contexto, exigirId(facturaId))
  if (!f || f.eliminadoEn) notFound()
  if (f.estado === 'borrador' && cambia) {
    const { series, impuestos } = await preparar(contexto, f.serieId)
    return (
      <div className="entrada flex flex-col gap-5">
        <Titulo titulo={t('ventas.borrador')} texto={t('ventas.borradorTexto')} ayuda={t('ventas.ayuda')} />
        <Editor empresaId={empresaId} id={f.id} cliente={f.contacto && { id: f.contacto.id, nombre: f.contacto.razonSocial }} series={series} impuestos={impuestos} administra={puedeTodo(rol, 'ajustes')}
          faltas={f.faltas.map((cual) => ({ cual, texto: t(`faltas.${cual}`, { fecha: f.serie.ultimaFecha ? fecha(f.serie.ultimaFecha) : '' }) }))}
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

const Persona = ({ p }: { p: Fiscal }) => <>{p.razonSocial}<span className="block text-suave">{p.nif}</span><span className="block text-suave">{[p.direccion, `${p.codigoPostal ?? ''} ${p.municipio ?? ''}`.trim()].filter(Boolean).join(', ')}</span></>

async function Ficha({ f, empresaId, contexto, cambia, contable, recien }: { f: Factura; empresaId: string; contexto: Contexto; cambia: boolean; contable: boolean; recien: boolean }) {
  const dia = hoy(), s = situacion(f, dia)
  const [asientos, datos] = contable && f.estado === 'emitida' ? await Promise.all([asientosDeDocumento(contexto, f.id), datosPorque(contexto, [f.id])]) : [[], null]
  const base = `/e/${empresaId}/ventas/facturas`
  const celdas = 'py-2 pl-3 text-right first:pl-0 first:text-left align-top'
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={f.codigo ? t('ventas.factura', { codigo: f.codigo }) : t('ventas.borrador')} ayuda={t('ventas.ayuda')}>
        {cambia && <Link href={`${base}/nueva?de=${f.id}`} className={estiloBoton()}><Copy size={16} aria-hidden />{t('ventas.duplicar')}</Link>}
        <a href={`${base}/${f.id}/pdf`} className={estiloBoton()} download><Download size={16} aria-hidden />{t('ventas.descargar')}</a>
        {cambia && f.estado === 'emitida' && <Cobrar empresaId={empresaId} id={f.id} hoy={dia} pendiente={euros(f.pendiente)} sugerido={f.pendiente > 0n ? paraEditar(aEuros(f.pendiente), 2) : ''} />}
      </Titulo>
      {recien && !f.cobros.length && <Aviso tono="correcto">{t('ventas.emitida', { codigo: f.codigo! })}</Aviso>}
      <div className="grid items-start gap-5 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-2">
          <Panel>
            <dl className="grid gap-4 sm:grid-cols-3">
              <Dato nombre={t('ventas.cliente')}>{f.cliente && <Persona p={f.cliente} />}</Dato><Dato nombre={t('ventas.fecha')}>{fecha(f.fecha)}</Dato><Dato nombre={t('ventas.formaPago')}>{t(`formasPago.${f.formaPago}`)}</Dato>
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
            <div className="flex items-center justify-between gap-3"><h2>{t('ventas.totalPagar')}</h2><Estado s={s} /></div>
            <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{euros(f.total)}</p>
            {f.estado === 'emitida' && <p className="mt-2 text-sm tabular-nums">{t('ventas.pendiente')}: <strong>{euros(f.pendiente)}</strong></p>}
          </section>
          <Panel>
            <dl className="flex flex-col gap-1.5 tabular-nums">{([
              ...descuentosDe(f), ...f.desglose.flatMap((g) => [[t('ventas.baseDe', { iva: g.nombre }), BigInt(g.base)], ...(g.mencion ? [] : [[g.nombre, BigInt(g.cuota)]])]), ...(f.cuotaRetencion ? [[t('ventas.retencionDe', { pct: numero(f.retencionPct) }), -f.cuotaRetencion]] : []),
            ] as [string, bigint][]).map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-suave">{k}</dt><dd>{euros(v)}</dd></div>)}</dl>
            {f.vencimientos.length > 0 && <><h3 className="mt-4 mb-1 font-semibold">{t('ventas.vencimientos')}</h3>
              <ul className="tabular-nums">{f.vencimientos.map((v, i) => <li key={i} className="flex justify-between gap-4 py-0.5"><span>{fecha(v.fecha)}</span><span className={v.pendiente ? '' : 'text-suave'}>{v.pendiente ? euros(v.pendiente) : t('situaciones.cobrada')}</span></li>)}</ul></>}
          </Panel>
          {f.estado === 'emitida' && <Panel>
            <h2 className="mb-1 text-lg font-semibold">{t('cobros.titulo')}</h2>
            {!f.cobros.length && <p className="text-suave">{t('cobros.ninguno')}</p>}
            <ul className="divide-y divide-linea">{f.cobros.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center gap-3 py-2.5"><span className="min-w-0 flex-1"><span className={cx('block font-medium tabular-nums', k.anuladoEn && 'text-suave line-through')}>{euros(k.importe)}</span><span className="text-sm text-suave">{fecha(k.fecha)}, {t(`medios.${k.medio}`)}</span></span>
                {k.anuladoEn ? <Pildora tono="aviso">{t('cobros.anulado')}</Pildora> : cambia && <AnularCobro empresaId={empresaId} id={k.id} importe={euros(k.importe)} />}</li>
            ))}</ul>
          </Panel>}
          {f.emitidaEn && <p className="flex items-start gap-2 text-sm text-suave"><Lock size={15} className="mt-0.5 shrink-0" aria-hidden />{t('ventas.fija', { fecha: fechaHora(f.emitidaEn) })}</p>}
        </div>
      </div>
    </div>
  )
}
