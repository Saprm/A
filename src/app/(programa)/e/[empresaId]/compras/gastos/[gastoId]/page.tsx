import { Plus, ScanLine } from 'lucide-react'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { AsientoTabla } from '@/componentes/asiento'
import { Persona } from '@/componentes/documento'
import Link from '@/componentes/enlace'
import { Dato } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { Visor } from '@/componentes/escaner/visor'
import { EstadoCompra } from '@/componentes/situacion'
import { Aviso, cx, estiloBoton, Panel, Pildora } from '@/componentes/ui'
import { entorno } from '@/config/entorno'
import type { Contexto } from '@/db/conexion'
import { situacionCompra } from '@/modulos/compras/calculo'
import { impuestosCompra, obtenerGasto, type Gasto } from '@/modulos/compras/servicio'
import { asientosDeDocumento, explicaciones } from '@/modulos/contabilidad/servicio'
import { aEuros, euros, importe, numero, paraEditar } from '@/modulos/dinero/calculo'
import { fecha, hoy } from '@/modulos/dinero/fechas'
import { porRevisar } from '@/modulos/escaner/servicio'
import { puedeVer } from '@/modulos/permisos/calculo'
import { exigirGastos, exigirId } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { AnularPago, Pagar, Reabrir } from '../controles'
import { Editor } from '../editor'
import { Leyendo } from '../leyendo'
import { aEditar, aGuardado } from '../preparar'

export const metadata = { title: t('compras.gastos') }

export default async function PaginaGasto({ params, searchParams }: { params: Promise<{ empresaId: string; gastoId: string }>; searchParams: Promise<{ confirmado?: string }> }) {
  const { empresaId, gastoId } = await params
  const { contexto, cambia, todo, rol } = await exigirGastos(empresaId)
  const g = await obtenerGasto(contexto, exigirId(gastoId))
  if (!g || g.eliminadoEn) notFound()
  const l = g.lectura, documento = l && <Visor url={`/e/${empresaId}/compras/gastos/${g.id}/archivo`} tipo={l.tipo} nombre={l.nombre} demostracion={entorno.demostracion} />
  if (g.estado === 'borrador' && cambia) {
    return (
      <div className="entrada flex flex-col gap-5">
        <Titulo titulo={g.codigo ? t('compras.corrigiendo', { codigo: g.codigo }) : t('compras.borrador')} texto={l ? undefined : t('compras.borradorTexto')} ayuda={t(l ? 'escaner.ayuda' : 'compras.ayuda')} />
        {l?.estado === 'pendiente' ? <Leyendo empresaId={empresaId} id={g.id} nombre={l.nombre} tipo={l.tipo}>{documento}</Leyendo> : <Editor empresaId={empresaId} id={g.id} inicial={aEditar(g)} primera={aGuardado(g)} nombreProveedor={g.contacto?.razonSocial ?? ''} impuestos={await impuestosCompra(contexto)} documento={documento} lectura={l ? { leida: l.estado === 'leida', dudas: l.dudas, proveedor: l.proveedor } : undefined} />}
      </div>
    )
  }
  return <Ficha g={g} documento={documento} empresaId={empresaId} contexto={contexto} cambia={cambia} paga={todo} contable={puedeVer(rol, 'contabilidad')} recien={(await searchParams).confirmado === 'si'} />
}

async function Ficha({ g, documento, empresaId, contexto, cambia, paga, contable, recien }: { g: Gasto; documento: ReactNode; empresaId: string; contexto: Contexto; cambia: boolean; paga: boolean; contable: boolean; recien: boolean }) {
  const siguientes = recien && g.lectura && cambia ? await porRevisar(contexto) : null
  const dia = hoy(), abono = g.total < 0n, debe = g.pendiente < 0n ? -g.pendiente : g.pendiente, positivo = (x: bigint) => euros(x < 0n ? -x : x)
  const asientos = contable && g.codigo ? await asientosDeDocumento(contexto, g.id) : [], porques = asientos.length ? await explicaciones(contexto, asientos) : null
  const celda = 'py-2 pl-3 text-right align-top first:pl-0 first:text-left'
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={g.codigo ? t(abono ? 'compras.abono' : 'compras.gasto', { codigo: g.codigo }) : t('compras.borrador')} ayuda={t('compras.ayuda')}>
        {cambia && <Link href={`/e/${empresaId}/compras/gastos/nuevo${g.contactoId ? `?proveedor=${g.contactoId}` : ''}`} className={estiloBoton()}><Plus size={16} aria-hidden />{t('compras.otro')}</Link>}
        {cambia && g.estado === 'confirmado' && <Reabrir empresaId={empresaId} id={g.id} />}
        {paga && g.estado === 'confirmado' && <Pagar empresaId={empresaId} id={g.id} hoy={dia} abono={abono} pendiente={euros(debe)} sugerido={debe ? paraEditar(aEuros(debe), 2) : ''} />}
      </Titulo>
      {recien && <Aviso tono="correcto">{t(g.pendiente ? 'compras.confirmado' : 'compras.confirmadoPagado', { codigo: g.codigo! })}{siguientes && !siguientes.length && ` ${t('escaner.terminado')}`}</Aviso>}
      {siguientes?.[0] && <p><Link href={`/e/${empresaId}/compras/gastos/${siguientes[0].id}`} className={estiloBoton({ tono: 'principal' })}><ScanLine size={16} aria-hidden />{t('escaner.siguiente', { n: siguientes.length })}</Link></p>}
      <div className="grid items-start gap-5 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-2">
          <Panel>
            <dl className="grid gap-4 sm:grid-cols-3">
              <Dato nombre={t('compras.proveedor')}>{g.proveedor ? <Persona p={g.proveedor} /> : t('compras.sinProveedor')}</Dato><Dato nombre={t(g.clase === 'tique' ? 'compras.numeroTique' : 'compras.numero')}>{g.numero}</Dato><Dato nombre={t('compras.fecha')}>{fecha(g.fecha)}</Dato>
              {g.vence && <Dato nombre={t('compras.vence')}>{fecha(g.vence)}</Dato>}{g.regimen !== 'nacional' && <Dato nombre={t('compras.regimen')}>{t(`regimenes.${g.regimen}`)}</Dato>}<Dato nombre={t('compras.autor')}>{g.autor}</Dato>{g.notas && <Dato nombre={t('compras.notas')}>{g.notas}</Dato>}
            </dl>
            <div className="mt-5 overflow-x-auto" tabIndex={0} role="region" aria-label={t('compras.enQue')}>
              <table className="w-full"><thead className="text-sm text-suave"><tr>{[t('compras.enQue'), t('compras.base'), t('ventas.iva'), t('compras.deducibleCorto')].map((x, i) => <th key={x} scope="col" className={cx(celda, 'border-b border-linea font-medium whitespace-nowrap', i === 3 && 'max-sm:hidden')}>{x}</th>)}</tr></thead>
                <tbody className="divide-y divide-linea tabular-nums">{g.lineas.map((l) => <tr key={l.id}><td className={cx(celda, 'break-words')}>{l.nombreCuenta}{l.concepto && <span className="block text-sm text-suave">{l.concepto}</span>}{l.etiquetas.length > 0 && <span className="mt-1 flex flex-wrap gap-1.5">{l.etiquetas.map((x) => <Pildora key={x} tono="neutro">{x}</Pildora>)}</span>}</td><td className={celda}>{importe(l.base)}</td><td className={cx(celda, 'whitespace-nowrap')}>{importe(l.cuota)}<span className="block text-sm text-suave">{numero(l.ivaPct)} %</span></td><td className={cx(celda, 'max-sm:hidden')}>{Number(l.ivaPct) ? `${numero(l.deduciblePct)} %` : ''}</td></tr>)}</tbody></table>
            </div>
          </Panel>
          {asientos.length > 0 && <section aria-labelledby="titulo-asientos" className="flex flex-col gap-3">
            <h2 id="titulo-asientos" className="text-lg font-semibold">{t('ventas.asientos')}</h2>
            {asientos.map((a) => <AsientoTabla key={a.id} a={a} empresaId={empresaId} porque={porques!.get(a.id)!} />)}
          </section>}
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <section className="rounded-panel bg-principal p-5 text-sobre-principal">
            <div className="flex items-center justify-between gap-3"><h2>{t(abono ? 'compras.aFavor' : 'compras.aPagar')}</h2><EstadoCompra s={situacionCompra(g, dia)} /></div>
            <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{positivo(g.total)}</p>
            {g.estado === 'confirmado' && <p className="mt-2 text-sm tabular-nums">{t('pagos.pendiente')}: <strong>{euros(debe)}</strong></p>}
          </section>
          <Panel><dl className="flex flex-col gap-1.5 tabular-nums">{([
            [t('ventas.base'), g.base], ...(g.cuotaIva ? [[t(g.regimen === 'nacional' ? 'ventas.iva' : 'compras.ivaPropio'), g.cuotaIva]] : []), ...(g.noDeducible ? [[t('compras.ivaNoDeducible'), g.noDeducible]] : []), ...(g.cuotaRetencion ? [[t('ventas.retencionDe', { pct: numero(g.retencionPct) }), -g.cuotaRetencion]] : []),
          ] as [string, bigint][]).map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-suave">{k}</dt><dd>{euros(v)}</dd></div>)}</dl></Panel>
          {g.codigo && <Panel>
            <h2 className="mb-1 text-lg font-semibold">{t('pagos.titulo')}</h2>
            {!g.pagos.length && <p className="text-suave">{t('pagos.ninguno')}</p>}
            <ul className="divide-y divide-linea">{g.pagos.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 py-2.5"><span className="min-w-0 flex-1"><span className={cx('block font-medium tabular-nums', p.anuladoEn && 'text-suave line-through')}>{positivo(p.importe)}</span><span className="text-sm text-suave">{fecha(p.fecha)}, {t(`medios.${p.medio}`)}</span></span>
                {p.anuladoEn ? <Pildora tono="aviso">{t('cobros.anulado')}</Pildora> : paga && g.estado === 'confirmado' && <AnularPago empresaId={empresaId} id={p.id} importe={positivo(p.importe)} />}</li>
            ))}</ul>
          </Panel>}
          {documento}
        </div>
      </div>
    </div>
  )
}
