import { Check, Pencil } from 'lucide-react'
import { notFound } from 'next/navigation'
import { AsientoTabla } from '@/componentes/asiento'
import { ConAsiento } from '@/componentes/con-asiento'
import Link from '@/componentes/enlace'
import { celda, Dato, Th, type Parametros } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { Aviso, cx, estiloBoton, Panel } from '@/componentes/ui'
import { VerMas } from '@/componentes/ver-mas'
import { cuadroAmortizacion, ultimoMesAcabado } from '@/modulos/activos/calculo'
import { facturasDeVenta, obtenerActivo } from '@/modulos/activos/servicio'
import { tablaDe } from '@/modulos/activos/tipos'
import { asientosDeDocumento, explicaciones } from '@/modulos/contabilidad/servicio'
import { aEuros, D, euros, importe, numero, paraEditar, sumar } from '@/modulos/dinero/calculo'
import { fecha, hoy } from '@/modulos/dinero/fechas'
import { exigirArea, exigirId } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { Apuntar, Deshacer, Eliminar, Vender, Volver } from '../controles'
import { FormularioActivo } from '../formulario'

export const metadata = { title: t('activos.titulo') }

const cifra = (x: bigint) => (x ? paraEditar(aEuros(x), 2) : '')

export default async function PaginaActivo({ params, searchParams }: { params: Promise<{ empresaId: string; activoId: string }>; searchParams: Promise<Parametros> }) {
  const { empresaId, activoId } = await params, { cambiar } = await searchParams, { contexto, cambia, empresa } = await exigirArea(empresaId, 'contabilidad'), simple = empresa.modo === 'simplificada', a = await obtenerActivo(contexto, exigirId(activoId))
  if (!a) notFound()
  const base = `/e/${empresaId}`, pct = new D(a.porcentaje), anios = pct.isZero() ? null : new D(100).div(pct).toDecimalPlaces(4)
  if (cambiar && cambia && !a.bajaFecha) return (
    <>
      <Titulo titulo={t('activos.cambiando', { nombre: a.nombre })} ayuda={t('activos.ayuda')} />
      <FormularioActivo empresaId={empresaId} id={a.id} tabla={tablaDe(empresa.tipo)} fijo={a.conAsientos} inicial={{ nombre: a.nombre, tipo: a.tipo, valor: cifra(a.valor), fechaCompra: a.fechaCompra, inicio: a.inicio, ...(anios?.isInteger() ? { modo: 'anios', vida: anios.toString() } : { modo: 'porcentaje', vida: pct.isZero() ? '' : paraEditar(pct.toDecimalPlaces(2)) }), residual: cifra(a.residual), previo: cifra(a.previo), previoHasta: a.previoHasta ?? '', notas: a.notas ?? '', compraId: a.compraId ?? '', cuenta: a.cuenta }} />
    </>
  )
  const asientos = (await asientosDeDocumento(contexto, a.id)).reverse(), porques = await explicaciones(contexto, asientos), cuadro = cuadroAmortizacion(a), ganado = (a.bajaPrecio ?? 0n) - (a.valor - a.amortizado)
  const dia = hoy(), falta = sumar(a.tramos.map((x) => x.importe))
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={a.nombre} texto={t(`tiposActivo.${a.tipo}`)} ayuda={t('activos.ayuda')}>{cambia && (a.bajaFecha ? <Volver empresaId={empresaId} id={a.id} /> : <>
        <Link href="?cambiar=si" className={estiloBoton()}><Pencil size={16} aria-hidden />{t('contabilidad.cambiar')}</Link>
        <Vender empresaId={empresaId} id={a.id} hoy={dia} facturas={(await facturasDeVenta(contexto)).filter((x) => x.fecha >= a.fechaCompra).map((x) => ({ id: x.id, fecha: x.fecha, base: cifra(x.base), texto: t('activos.enFactura', { codigo: x.codigo!, cliente: x.cliente, base: euros(x.base) }) }))} />
        {a.tramos.length > 0 && <Apuntar empresaId={empresaId} id={a.id} hasta={ultimoMesAcabado(dia)} lineas={a.tramos.map((x) => [fecha(x.fecha), euros(x.importe)])} />}
      </>)}</Titulo>
      {a.bajaFecha && <Aviso tono="correcto">{a.bajaMotivo === 'venta' ? t('activos.vendidoEl', { fecha: fecha(a.bajaFecha), importe: euros(a.bajaPrecio ?? 0n) }) : t('activos.bajaEl', { fecha: fecha(a.bajaFecha) })} {t(ganado > 0n ? 'activos.ganado' : ganado < 0n ? 'activos.perdido' : 'activos.niUno', { importe: euros(ganado < 0n ? -ganado : ganado) })}</Aviso>}
      <ConAsiento asiento={!simple && asientos.length > 0 && <VerMas texto={t('activos.verAsientos', { n: asientos.length })} cuantas={4} filas={asientos.map((x) => <AsientoTabla key={x.id} a={x} empresaId={empresaId} porque={porques.get(x.id)!} cambia={cambia} />)} />} principal={<>
        {!a.bajaFecha && <section className="grid grid-cols-2 gap-4 rounded-panel bg-principal p-5 text-sobre-principal"><div><h2>{t('activos.queda')}</h2><p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{euros(a.valor - a.amortizado)}</p></div><div className="text-right"><p>{t('activos.amortizado')}</p><p className="mt-1 text-lg font-medium tabular-nums">{euros(a.amortizado)}</p></div>
          {falta > 0n && <p className="col-span-2 text-sm">{t('activos.pendienteTexto', { fecha: fecha(ultimoMesAcabado(dia)), importe: euros(falta) })}</p>}</section>}
        {cuadro.length > 0 ? <Panel><h2 className="mb-2 text-lg font-semibold">{t('activos.cuadro')}</h2>
          <table className="w-full"><thead><tr><Th>{t('activos.anio')}</Th><Th derecha>{t('activos.cuota')}</Th><Th derecha className="max-sm:hidden">{t('activos.acumulada')}</Th><Th derecha>{t('activos.resto')}</Th></tr></thead>
            <VerMas columnas={4} cuantas={10} desde={Math.max(0, Math.min(cuadro.length - 10, cuadro.findIndex((x) => x.acumulada > a.amortizado) - 2))} texto={t('activos.verFinal', { n: cuadro.length })} filas={[
              ...(a.previo ? [<Fila key="antes" k={t('activos.antes')} cuota={a.previo} acumulada={a.previo} queda={a.valor - a.previo} hecho />] : []),
              ...cuadro.map((x) => <Fila key={x.anio} k={String(x.anio)} cuota={x.cuota} acumulada={x.acumulada} queda={x.queda} hecho={x.acumulada <= a.amortizado} />)]} /></table>
        </Panel> : pct.isZero() && <p className="rounded-xl bg-tinte px-4 py-3">{t('activos.terreno')}</p>}
      </>}>
        <Panel><h2 className="mb-3 text-lg font-semibold">{t('activos.datos')}</h2><dl className="grid grid-cols-2 gap-4">
          <Dato nombre={t('activos.compro')}>{euros(a.valor)}</Dato><Dato nombre={t('activos.fechaCompra')}>{fecha(a.fechaCompra)}</Dato>{!pct.isZero() && <><Dato nombre={t('activos.inicio')}>{fecha(a.inicio)}</Dato><Dato nombre={t('activos.vida')}>{anios?.isInteger() ? `${anios} ${t('activos.anios')}` : t('activos.pct', { pct: numero(pct) })}</Dato></>}{a.residual > 0n && <Dato nombre={t('activos.residual')}>{euros(a.residual)}</Dato>}
          {!simple && <Dato nombre={t('activos.cuenta')}><Link href={`${base}/contabilidad/mayor?cuenta=${a.cuenta}`} className="rounded font-medium text-principal hover:underline">{a.cuenta}</Link></Dato>}{a.compra && <Dato nombre={t('activos.compra')}><Link href={`${base}/compras/gastos/${a.compra.id}`} className="rounded font-medium text-principal hover:underline">{a.compra.codigo}</Link></Dato>}{a.factura && <Dato nombre={t('activos.factura')}><Link href={`${base}/ventas/facturas/${a.factura.id}`} className="rounded font-medium text-principal hover:underline">{a.factura.codigo}</Link></Dato>}
        </dl>{a.notas && <p className="mt-4 break-words whitespace-pre-line text-suave">{a.notas}</p>}</Panel>
        {cambia && !a.bajaFecha && <div className="flex flex-wrap gap-2.5">{a.conAsientos && <Deshacer empresaId={empresaId} id={a.id} />}{!a.conAsientos && <Eliminar empresaId={empresaId} id={a.id} />}</div>}
      </ConAsiento>
    </div>
  )
}

const Fila = ({ k, cuota, acumulada, queda, hecho }: { k: string; cuota: bigint; acumulada: bigint; queda: bigint; hecho: boolean }) => (
  <tr className={cx(hecho && 'text-suave')}><th scope="row" className={cx(celda, 'text-left font-medium')}><span className="inline-flex items-center gap-1.5">{k}{hecho && <Check size={14} className="text-correcto" aria-label={t('activos.yaApuntado')} />}</span></th><td className={cx(celda, 'text-right')}>{importe(cuota)}</td><td className={cx(celda, 'text-right max-sm:hidden')}>{importe(acumulada)}</td><td className={cx(celda, 'text-right')}>{importe(queda)}</td></tr>
)
