import { Car, HandCoins, Plus, Repeat, ScanLine, Utensils } from 'lucide-react'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { Anotacion } from '@/componentes/anotacion'
import { AsientoTabla } from '@/componentes/asiento'
import { ConAsiento } from '@/componentes/con-asiento'
import { Persona } from '@/componentes/documento'
import Link from '@/componentes/enlace'
import { PildorasEtiquetas } from '@/componentes/etiquetas'
import { Dato } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { Visor } from '@/componentes/escaner/visor'
import { EstadoCompra } from '@/componentes/situacion'
import { Aviso, cx, estiloBoton, Panel, Pildora } from '@/componentes/ui'
import { entorno } from '@/config/entorno'
import type { Contexto } from '@/db/conexion'
import { tarjetasParaPagar } from '@/modulos/compras/tarjetas'
import { situacionCompra } from '@/modulos/compras/calculo'
import { limiteDe } from '@/modulos/compras/dietas'
import { impuestosCompra, obtenerGasto, type Gasto } from '@/modulos/compras/servicio'
import { asientosDeDocumento, explicaciones } from '@/modulos/contabilidad/servicio'
import { aEuros, euros, importe, numero, paraEditar } from '@/modulos/dinero/calculo'
import { fecha, hoy, sumarDias } from '@/modulos/dinero/fechas'
import { porRevisar } from '@/modulos/escaner/servicio'
import { cuotaDesde } from '@/modulos/previos/tipos'
import { puedeTodo, puedeVer } from '@/modulos/permisos/calculo'
import { anotacionDe } from '@/modulos/libros/servicio'
import { exigirGastos, exigirId } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { AnularPago, Pagar, Reabrir } from '../controles'
import { Repetir } from '../../recurrentes/controles'
import { Viaje } from '../desplazamiento'
import { Editor } from '../editor'
import { Leyendo } from '../leyendo'
import { aEditar, aGuardado, aViaje, personasDe } from '../preparar'

export const metadata = { title: t('compras.gastos') }

export default async function PaginaGasto({ params, searchParams }: { params: Promise<{ empresaId: string; gastoId: string }>; searchParams: Promise<{ confirmado?: string }> }) {
  const { empresaId, gastoId } = await params
  const { contexto, cambia, todo, rol, empresa, usuario } = await exigirGastos(empresaId)
  const g = await obtenerGasto(contexto, exigirId(gastoId))
  if (!g || g.eliminadoEn) notFound()
  const l = g.lectura, documento = l && <Visor url={`/e/${empresaId}/compras/gastos/${g.id}/archivo`} tipo={l.tipo} nombre={l.nombre} demostracion={entorno.demostracion} />
  const personas = g.estado === 'borrador' && cambia ? await personasDe(contexto, empresa.tipo, todo) : null
  if (personas && g.clase === 'desplazamiento') {
    return (
      <div className="entrada flex flex-col gap-5">
        <Titulo titulo={g.codigo ? t('viajes.corrigiendo', { codigo: g.codigo }) : t('viajes.nuevo')} texto={t('viajes.texto')} ayuda={t('viajes.ayuda')} />
        <Viaje empresaId={empresaId} id={g.id} hoy={hoy()} inicial={aViaje(g)} primera={aGuardado(g)} personas={personas} nombre={g.empleado?.nombre ?? usuario.name} />
      </div>
    )
  }
  if (personas) {
    return (
      <div className="entrada flex flex-col gap-5">
        <Titulo titulo={g.codigo ? t('compras.corrigiendo', { codigo: g.codigo }) : t('compras.borrador')} texto={l ? undefined : t('compras.borradorTexto')} ayuda={t(l ? 'escaner.ayuda' : 'compras.ayuda')} />
        {l?.estado === 'pendiente' ? <Leyendo empresaId={empresaId} id={g.id} nombre={l.nombre} tipo={l.tipo}>{documento}</Leyendo> : <Editor empresaId={empresaId} id={g.id} inicial={aEditar(g)} primera={aGuardado(g)} nombreProveedor={g.contacto?.razonSocial ?? ''} impuestos={await impuestosCompra(contexto)} personas={personas} repetido={!!g.recurrenteId} documento={documento} lectura={l ? { leida: l.estado === 'leida', dudas: l.dudas, proveedor: l.proveedor } : undefined} />}
      </div>
    )
  }
  return <Ficha g={g} documento={documento} empresaId={empresaId} contexto={contexto} cambia={cambia} paga={todo} contable={puedeVer(rol, 'contabilidad')} apunta={puedeTodo(rol, 'contabilidad')} simple={empresa.modo === 'simplificada'} recien={(await searchParams).confirmado === 'si'} />
}

async function Ficha({ g, documento, empresaId, contexto, cambia, paga, contable, apunta, simple, recien }: { /** Contabilidad simplificada: su anotación en el libro en vez del asiento. */ simple: boolean; apunta: boolean; g: Gasto; documento: ReactNode; empresaId: string; contexto: Contexto; cambia: boolean; paga: boolean; contable: boolean; recien: boolean }) {
  const tarjetas = g.clase === 'desplazamiento' ? [] : await tarjetasParaPagar(contexto)
  const siguientes = recien && g.lectura && cambia ? await porRevisar(contexto) : null
  const viaje = g.clase === 'desplazamiento', dia = hoy(), abono = g.total < 0n, debe = g.pendiente < 0n ? -g.pendiente : g.pendiente, positivo = (x: bigint) => euros(x < 0n ? -x : x)
  const anotado = contable && simple && g.estado === 'confirmado' ? await anotacionDe(contexto, 'compra', g.id) : []
  const asientos = contable && !simple && g.codigo ? await asientosDeDocumento(contexto, g.id) : [], porques = asientos.length ? await explicaciones(contexto, asientos) : null
  const celda = 'py-2 pl-3 text-right align-top first:pl-0 first:text-left'
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={g.codigo ? t(viaje ? 'viajes.codigo' : abono ? 'compras.abono' : 'compras.gasto', { codigo: g.codigo }) : t(viaje ? 'viajes.nuevo' : 'compras.borrador')} ayuda={t(viaje ? 'viajes.ayuda' : 'compras.ayuda')}>
        {cambia && <Link href={`/e/${empresaId}/compras/gastos/nuevo${viaje ? '?tipo=desplazamiento' : g.contactoId ? `?proveedor=${g.contactoId}` : ''}`} className={estiloBoton()}><Plus size={16} aria-hidden />{t(viaje ? 'viajes.otro' : 'compras.otro')}</Link>}
        {cambia && g.estado === 'confirmado' && <Reabrir empresaId={empresaId} id={g.id} />}
        {paga && !viaje && !abono && g.estado === 'confirmado' && <Repetir empresaId={empresaId} id={g.id} yaSeRepite={g.seRepite} proxima={cuotaDesde(g.fecha, 1, sumarDias(g.fecha > dia ? g.fecha : dia, 1))} />}
        {paga && !viaje && g.estado === 'confirmado' && <Pagar tarjetas={tarjetas} empresaId={empresaId} id={g.id} hoy={dia} abono={abono} pendiente={euros(debe)} sugerido={debe ? paraEditar(aEuros(debe), 2) : ''} />}
      </Titulo>
      {recien && <Aviso tono="correcto">{t(viaje ? 'viajes.confirmado' : g.pendiente ? 'compras.confirmado' : 'compras.confirmadoPagado', { codigo: g.codigo! })}{siguientes && !siguientes.length && ` ${t('escaner.terminado')}`}</Aviso>}
      {siguientes?.[0] && <p><Link href={`/e/${empresaId}/compras/gastos/${siguientes[0].id}`} className={estiloBoton({ tono: 'principal' })}><ScanLine size={16} aria-hidden />{t('escaner.siguiente', { n: siguientes.length })}</Link></p>}
      <ConAsiento titulo={simple ? t('libros.anotacion') : undefined} asiento={anotado.length > 0 ? <Anotacion filas={anotado} libro="gastos" empresaId={empresaId} /> : asientos.length > 0 && asientos.map((a) => <AsientoTabla key={a.id} a={a} empresaId={empresaId} porque={porques!.get(a.id)!} cambia={apunta} />)} principal={<>
          <Panel>
            <dl className="grid gap-4 sm:grid-cols-3">
              {viaje ? <Dato nombre={t('devolver.persona')}>{g.empleado?.nombre}</Dato> : <><Dato nombre={t('compras.proveedor')}>{g.proveedor ? <Persona p={g.proveedor} /> : t('compras.sinProveedor')}</Dato><Dato nombre={t(g.clase === 'tique' ? 'compras.numeroTique' : 'compras.numero')}>{g.numero}</Dato></>}<Dato nombre={t(viaje ? 'ventas.fecha' : 'compras.fecha')}>{fecha(g.fecha)}</Dato>
              {g.vence && <Dato nombre={t('compras.vence')}>{fecha(g.vence)}</Dato>}{g.regimen !== 'nacional' && <Dato nombre={t('compras.regimen')}>{t(`regimenes.${g.regimen}`)}</Dato>}<Dato nombre={t('compras.autor')}>{g.autor}</Dato>{g.notas && <Dato nombre={t('compras.notas')}>{g.notas}</Dato>}
            </dl>
            {viaje ? <ul className="mt-5 divide-y divide-linea border-t border-linea">{g.tramos.map((x) => (
              <li key={x.id} className="flex items-start gap-3 py-2.5">{x.tipo === 'km' ? <Car size={17} className="mt-1 shrink-0 text-principal" aria-hidden /> : <Utensils size={17} className="mt-1 shrink-0 text-principal" aria-hidden />}
                <span className="min-w-0 flex-1"><span className="block font-medium break-words">{x.lugar}</span><span className="block text-sm break-words text-suave">{fecha(x.fecha)}, {x.motivo}</span>
                  <span className="block text-sm text-suave tabular-nums">{t(x.tipo === 'km' ? 'viajes.resumenKm' : Number(x.cantidad) === 1 ? 'viajes.resumenDia' : 'viajes.resumenDias', { n: numero(x.cantidad), precio: numero(x.precio, 2) })}{(['noche', 'extranjero'] as const).filter((k) => x[k]).map((k) => `, ${t(`viajes.${k}`).toLowerCase()}`)}</span>
                  {x.exceso > 0n && <span className="mt-1 block text-sm font-medium text-aviso">{t('viajes.exceso', { importe: euros(x.exceso), limite: `${numero(limiteDe(x), 2)} €` })}</span>}</span>
                <span className="font-medium whitespace-nowrap tabular-nums">{euros(x.importe)}</span></li>
            ))}</ul> : <div className="mt-5 overflow-x-auto" tabIndex={0} role="region" aria-label={t('compras.enQue')}>
              <table className="w-full"><thead className="text-sm text-suave"><tr>{[t('compras.enQue'), t('compras.base'), t('ventas.iva'), t('compras.deducibleCorto')].map((x, i) => <th key={x} scope="col" className={cx(celda, 'border-b border-linea font-medium whitespace-nowrap', i === 3 && 'max-sm:hidden')}>{x}</th>)}</tr></thead>
                <tbody className="divide-y divide-linea tabular-nums">{g.lineas.map((l) => <tr key={l.id}><td className={cx(celda, 'break-words')}>{l.nombreCuenta}{l.concepto && <span className="block text-sm text-suave">{l.concepto}</span>}<PildorasEtiquetas reparto={l.reparto} className="mt-1" /></td><td className={celda}>{importe(l.base)}</td><td className={cx(celda, 'whitespace-nowrap')}>{importe(l.cuota)}<span className="block text-sm text-suave">{numero(l.ivaPct)} %</span></td><td className={cx(celda, 'max-sm:hidden')}>{Number(l.ivaPct) ? `${numero(l.deduciblePct)} %` : ''}</td></tr>)}</tbody></table>
            </div>}
          </Panel>
        </>}>
          <section className="rounded-panel bg-principal p-5 text-sobre-principal">
            <div className="flex items-center justify-between gap-3"><h2>{t(viaje ? 'compras.totalViaje' : abono ? 'compras.aFavor' : 'compras.aPagar')}</h2><EstadoCompra s={situacionCompra(g, dia)} /></div>
            <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{positivo(g.total)}</p>
            {g.estado === 'confirmado' && !viaje && <p className="mt-2 text-sm tabular-nums">{t('pagos.pendiente')}: <strong>{euros(debe)}</strong></p>}
          </section>
          {g.estado === 'confirmado' && g.empleadoId && <Link href={`/e/${empresaId}/compras/devolver/${g.empleadoId}`} className={estiloBoton()}><HandCoins size={16} aria-hidden />{t('viajes.verCuenta')}</Link>}
          {g.seRepite && paga && <p className="flex flex-wrap items-center gap-x-2 text-sm text-suave"><Repeat size={15} aria-hidden />{t('recurrentes.seRepite')} <Link href={`/e/${empresaId}/compras/recurrentes`} className="font-medium text-principal underline">{t('recurrentes.ver')}</Link></p>}
          {!viaje && <Panel><dl className="flex flex-col gap-1.5 tabular-nums">{([
            [t('ventas.base'), g.base], ...(g.cuotaIva ? [[t(g.regimen === 'nacional' ? 'ventas.iva' : 'compras.ivaPropio'), g.cuotaIva]] : []), ...(g.noDeducible ? [[t('compras.ivaNoDeducible'), g.noDeducible]] : []), ...(g.cuotaRetencion ? [[t('ventas.retencionDe', { pct: numero(g.retencionPct) }), -g.cuotaRetencion]] : []),
          ] as [string, bigint][]).map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-suave">{k}</dt><dd>{euros(v)}</dd></div>)}</dl></Panel>}
          {g.codigo && !viaje && <Panel>
            <h2 className="mb-1 text-lg font-semibold">{t('pagos.titulo')}</h2>
            {!g.pagos.length && <p className="text-suave">{t('pagos.ninguno')}</p>}
            <ul className="divide-y divide-linea">{g.pagos.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 py-2.5"><span className="min-w-0 flex-1"><span className={cx('block font-medium tabular-nums', p.anuladoEn && 'text-suave line-through')}>{positivo(p.importe)}</span><span className="text-sm text-suave">{fecha(p.fecha)}, {p.medio === 'empleado' && g.empleado ? g.empleado.nombre : tarjetas.find((x) => x.id === p.tarjetaId)?.nombre ?? t(`medios.${p.medio}`)}</span></span>
                {p.anuladoEn ? <Pildora tono="aviso">{t('cobros.anulado')}</Pildora> : paga && g.estado === 'confirmado' && <AnularPago empresaId={empresaId} id={p.id} importe={positivo(p.importe)} />}</li>
            ))}</ul>
          </Panel>}
          {documento}
      </ConAsiento>
    </div>
  )
}
