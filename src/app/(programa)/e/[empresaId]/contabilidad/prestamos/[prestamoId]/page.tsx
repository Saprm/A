import { Check } from 'lucide-react'
import { notFound } from 'next/navigation'
import { AsientoTabla } from '@/componentes/asiento'
import { ConAsiento } from '@/componentes/con-asiento'
import Link from '@/componentes/enlace'
import { celda, Dato, Th } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { cx, Panel, Pildora } from '@/componentes/ui'
import { VerMas } from '@/componentes/ver-mas'
import { asientosDeDocumento, explicaciones } from '@/modulos/contabilidad/servicio'
import { aEuros, euros, importe, numero, paraEditar } from '@/modulos/dinero/calculo'
import { fecha, hoy } from '@/modulos/dinero/fechas'
import { obtenerPrestamo } from '@/modulos/prestamos/servicio'
import { exigirArea, exigirId } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { Deshacer, DeshacerUno, Eliminar, Mover, Pagar, Pasar, Renombrar, Revisar } from '../controles'

export const metadata = { title: t('prestamos.titulo') }

const aviso = 'animate-aparecer rounded-xl bg-aviso-fondo px-4 py-3 text-aviso'

export default async function PaginaPrestamo({ params }: { params: Promise<{ empresaId: string; prestamoId: string }> }) {
  const { empresaId, prestamoId } = await params, { contexto, cambia, empresa } = await exigirArea(empresaId, 'contabilidad'), simple = empresa.modo === 'simplificada', p = await obtenerPrestamo(contexto, exigirId(prestamoId))
  if (!p) notFound()
  const poliza = p.clase === 'poliza', suyo = { empresaId, id: p.id }, x = p.proxima, dia = hoy(), cifra = (v: bigint) => paraEditar(aEuros(v), 2)
  const asientos = (await asientosDeDocumento(contexto, p.id)).reverse(), porques = await explicaciones(contexto, asientos), pagadas = p.cuotas.some((k) => k.asientoId)
  const saldo = p.saldoCorto + p.saldoLargo, falta = p.corto - p.saldoCorto, pasa = !poliza && saldo === p.pendiente && falta > 0n ? (falta < p.saldoLargo ? falta : p.saldoLargo) : 0n
  const mayor = (c: string) => <Link href={`/e/${empresaId}/contabilidad/mayor?cuenta=${c}`} className="rounded font-medium text-principal hover:underline">{c}</Link>
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={p.nombre} texto={`${t(`clasesPrestamo.${p.clase}`)}, ${t('prestamos.interes', { pct: numero(p.tipoInteres) })}`} ayuda={t('prestamos.ayuda')}>{cambia && (poliza ? <Mover {...suyo} hoy={dia} /> : x && <><Revisar {...suyo} desde={x.fecha} /><Pagar key={x.id} {...suyo} numero={x.numero} fecha={x.fecha < dia ? x.fecha : dia} hoy={dia} capital={cifra(x.capital)} interes={cifra(x.interes)} /></>)}</Titulo>
      {p.atrasadas > 0 && <p className={cx(aviso, 'font-medium')}>{t(p.atrasadas === 1 ? 'prestamos.unaAtrasada' : 'prestamos.atrasadas', { n: p.atrasadas })}</p>}
      {!poliza && saldo !== p.pendiente && <p className={aviso}>{t('prestamos.descuadre', { cuadro: euros(p.pendiente), saldo: euros(saldo), cuentas: [p.cuentaCorto, p.cuentaLargo].join(', ') })}</p>}
      {pasa > 0n && <div className={cx(aviso, 'flex flex-wrap items-center gap-3')}><p className="min-w-0 flex-1 basis-60">{t('prestamos.pasarAviso', { importe: euros(pasa) })}</p>{cambia && <Pasar {...suyo} importe={euros(pasa)} />}</div>}
      <ConAsiento asiento={!simple && asientos.length > 0 && <VerMas texto={t('activos.verAsientos', { n: asientos.length })} cuantas={4} filas={asientos.map((a) => <AsientoTabla key={a.id} a={a} empresaId={empresaId} porque={porques.get(a.id)!} cambia={cambia} />)} />} principal={<>
        <section className="grid grid-cols-2 gap-4 rounded-panel bg-principal p-5 text-sobre-principal"><div className="col-span-2"><h2>{t(poliza ? 'prestamos.dispuesto' : 'prestamos.debes')}</h2><p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{euros(p.pendiente)}</p></div>
          {(poliza ? [['prestamos.disponible', p.importe - p.pendiente], ['prestamos.limite', p.importe]] as const : [['prestamos.corto', p.corto], ['prestamos.largo', p.largo]] as const).map(([k, v]) => <div key={k}><p className="text-sm">{t(k)}</p><p className="font-medium tabular-nums">{euros(v)}</p></div>)}</section>
        {poliza ? <Panel><h2 className="text-lg font-semibold">{t('prestamos.movimientos')}</h2>{!p.movimientos.length ? <p className="mt-1 text-suave">{t('prestamos.sinMovimientos')}</p> : <ul className="mt-1 divide-y divide-linea">{p.movimientos.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-3 py-2.5"><span className="min-w-0 flex-1 basis-40"><span className={cx('block break-words', m.anulado && 'text-suave line-through')}>{m.concepto}</span><span className="text-sm text-suave">{fecha(m.fecha)}</span></span><span className="font-medium tabular-nums">{euros(m.importe)}</span>{m.anulado ? <Pildora tono="neutro">{t('prestamos.deshecho')}</Pildora> : cambia && <DeshacerUno {...suyo} asientoId={m.id} que={m.concepto} />}</li>
        ))}</ul>}</Panel> : <Panel><h2 className="mb-2 text-lg font-semibold">{t('prestamos.cuadro')}</h2>
          <table className="w-full"><thead><tr><Th>{t('prestamos.vencimiento')}</Th><Th derecha className="max-sm:hidden">{t('prestamos.capital')}</Th><Th derecha className="max-sm:hidden">{t('prestamos.intereses')}</Th><Th derecha>{t('prestamos.cuota')}</Th><Th derecha>{t('prestamos.queda')}</Th></tr></thead>
            <VerMas columnas={5} desde={Math.max(0, Math.min(p.cuotas.length - 12, p.cuotas.findIndex((k) => !k.asientoId) - 2))} texto={t('prestamos.verTodas', { n: p.cuotas.length })} filas={p.cuotas.map((k) => (
              <tr key={k.id} className={cx(k.asientoId && 'text-suave')}><th scope="row" className={cx(celda, 'text-left font-normal')}><span className="flex flex-wrap items-center gap-x-2"><span className="w-7 text-sm text-suave">{k.numero}</span>{fecha(k.fecha)}{k.asientoId ? <Check size={14} className="text-correcto" aria-label={t('prestamos.pagada')} /> : k.fecha <= dia && <Pildora tono="aviso">{t('prestamos.vencida')}</Pildora>}</span></th>
                <td className={cx(celda, 'text-right max-sm:hidden')}>{importe(k.capital)}</td><td className={cx(celda, 'text-right max-sm:hidden')}>{importe(k.interes)}</td><td className={cx(celda, 'text-right font-medium')}>{importe(k.capital + k.interes)}</td><td className={cx(celda, 'text-right')}>{importe(k.queda)}</td></tr>
            ))} /></table></Panel>}
      </>}>
        <Panel><dl className="grid grid-cols-2 gap-4"><Dato nombre={t(poliza ? 'prestamos.fechaPoliza' : 'prestamos.fecha')}>{fecha(p.fecha)}</Dato>{p.vence && <Dato nombre={t('prestamos.vence')}>{fecha(p.vence)}</Dato>}{!simple && <Dato nombre={t('activos.cuenta')}>{mayor(p.cuentaCorto)}{p.cuentaLargo && <><br />{mayor(p.cuentaLargo)}</>}</Dato>}{!poliza && <Dato nombre={t('prestamos.importe')}>{euros(p.importe)}</Dato>}</dl></Panel>
        {cambia && <div className="flex flex-wrap gap-2.5">{pagadas && <Deshacer {...suyo} />}<Renombrar {...suyo} nombre={p.nombre} /><Eliminar {...suyo} nombre={p.nombre} /></div>}
      </ConAsiento>
    </div>
  )
}
