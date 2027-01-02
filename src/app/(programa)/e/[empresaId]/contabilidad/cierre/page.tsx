import { CalendarCheck, CircleCheck, FileText, Lock } from 'lucide-react'
import type { ReactNode } from 'react'
import { AsientoPrevio } from '@/componentes/asiento-previo'
import Link from '@/componentes/enlace'
import { Vacio, type Parametros } from '@/componentes/listado'
import { Flecha } from '@/componentes/movimiento'
import { Titulo } from '@/componentes/pagina'
import { Aviso, cx, estiloBoton, Panel, Pildora } from '@/componentes/ui'
import { aniosConAsientos, datosCierre, type PropuestaVista } from '@/modulos/contabilidad/cierre'
import type { AsientoLista } from '@/modulos/contabilidad/servicio'
import type { PasoCierre } from '@/modulos/contabilidad/tipos'
import { euros } from '@/modulos/dinero/calculo'
import { hoy } from '@/modulos/dinero/fechas'
import { exigirCompleta } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { tareasDe } from '../tareas'
import { Bloquear, Cerrar, Deshacer, Existencias, HacerIva, HacerPaso, Impuesto, QuitarIva, QuitarPaso, VerAsientos } from './controles'

export const metadata = { title: t('contabilidad.cierre') }

type Estado = 'hecho' | 'pendiente' | 'revisar' | 'nada'
const abs = (x: bigint) => (x < 0n ? -x : x)

export default async function Cierre({ params, searchParams }: { params: Promise<{ empresaId: string }>; searchParams: Promise<Parametros> }) {
  const { empresaId } = await params, p = await searchParams, { contexto, cambia } = await exigirCompleta(empresaId), anios = await aniosConAsientos(contexto)
  const actual = Number(hoy().slice(0, 4)), base = `/e/${empresaId}`
  // Por defecto, el primer año acabado que sigue abierto. Si no hay ninguno, el último
  const anio = anios.find((x) => String(x.anio) === p.anio)?.anio ?? anios.findLast((x) => !x.cerrado && x.anio < actual)?.anio ?? anios.find((x) => x.anio < actual)?.anio ?? anios[0]?.anio
  if (!anio) return <><Titulo titulo={t('contabilidad.cierre')} ayuda={t('cierre.ayuda')} /><Vacio Icono={CalendarCheck} titulo={t('cierre.vacio')} texto={t('cierre.vacioTexto')} /></>
  const d = await datosCierre(contexto, anio), toca = cambia && !d.cerrado, suyos = { empresaId, anio }, sociedad = d.empresa.tipo !== 'autonomo'
  const de = (tipo: AsientoLista['tipo']) => d.hechos.filter((x) => x.tipo === tipo), tareas = tareasDe({ ...d.revision, activos: 0 }, base, `${anio}-01-01`, `${anio}-12-31`)
  const trimestres = d.iva.map((x) => ({ ...x, hechos: de('liquidacion_iva').filter((a) => a.fecha === x.hasta) })), porHacer = trimestres.some((x) => x.propuesta && x.acabado), guardado = d.impuesto.guardado
  const cambiado = !!guardado && !d.cerrado && BigInt(guardado.antes) !== d.impuesto.antes

  const estados: Partial<Record<PasoCierre, Estado>> = {
    repaso: tareas.length ? 'revisar' : 'hecho', iva: porHacer ? 'pendiente' : trimestres.some((x) => x.hechos.length) ? 'hecho' : 'nada',
    amortizacion: d.amortizacion.length ? 'pendiente' : 'hecho', existencias: de('existencias').length ? 'hecho' : d.compra || d.existencias.some((x) => x.saldo) ? 'revisar' : 'nada', deudas: d.deudas.length ? 'pendiente' : 'hecho',
    ...(sociedad ? { impuesto: cambiado ? 'revisar' : guardado ? 'hecho' : 'pendiente' } : { titular: d.titular ? 'pendiente' : 'hecho' }), cierre: d.cerrado ? 'hecho' : 'pendiente',
  }
  // Lo del 31 de diciembre no se puede hacer hasta que llegue
  const pasos = (Object.entries(estados) as [PasoCierre, Estado][]).filter(([k]) => d.terminado || k === 'repaso' || k === 'iva'), abierto = pasos.find(([, x]) => x === 'pendiente' || x === 'revisar')?.[0]
  const faltan = pasos.filter(([k, x]) => k !== 'cierre' && (x === 'pendiente' || x === 'revisar')).map(([k]) => t(`cierre.p_${k}`))
  const hecho = (lista: AsientoLista[]) => lista.map((a) => <AsientoPrevio key={a.id} {...a} />), proponer = (lista: PropuestaVista[]) => lista.map((a, i) => <AsientoPrevio key={i} {...a} />)
  const asiento = (fecha: string, concepto: string, [debe, a]: [string, string], [haber, b]: [string, string], importe: bigint): PropuestaVista => ({ tipo: 'manual', fecha, concepto, apuntes: [{ cuenta: debe, nombre: a, debe: importe, haber: 0n }, { cuenta: haber, nombre: b, debe: 0n, haber: importe }] })

  const cuerpo: Record<PasoCierre, () => ReactNode> = {
    repaso: () => <>{tareas.length ? <ul className="divide-y divide-linea">{tareas.map((x) => <li key={x.texto}><Link href={x.href} className="group flex items-center gap-2.5 py-2 transition-colors hover:text-principal"><span className="min-w-0 flex-1 break-words">{x.texto}</span><Flecha size={16} /></Link></li>)}</ul> : <p>{t('cierre.repasoBien')}</p>}<p className="text-sm text-suave">{t('cierre.repasoOjo')}</p></>,
    iva: () => <ul className="divide-y divide-linea">{trimestres.map((x) => {
      const listo = [...x.hechos, ...(x.propuesta ? [x.propuesta] : [])], sale = listo.flatMap((a) => a.apuntes).reduce((s, a) => (a.cuenta.startsWith('4750') ? s + a.haber : a.cuenta.startsWith('4700') && a.debe ? s - a.debe : s), 0n)
      return <li key={x.n} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
        <span className="min-w-32 flex-1"><strong className="font-semibold">{t('cierre.trimestre', { n: x.n })}</strong><span className="block text-suave">{!listo.length ? t('cierre.sinIva') : `${t(sale < 0n ? 'cierre.afavor' : 'cierre.apagar')}: ${euros(abs(sale))}`}</span>{x.hechos.length > 0 && x.propuesta && <span className="block text-sm text-aviso">{t('cierre.complementario')}</span>}</span>
        {x.hechos.length > 0 && <VerAsientos titulo={t('cierre.conceptoIva', { n: x.n, anio })}>{hecho(x.hechos)}</VerAsientos>}
        {x.propuesta ? !x.acabado ? <span className="text-suave">{t('cierre.sinAcabar')}</span> : x.falta ? <span className="text-suave">{t('cierre.faltaAnterior')}</span> : toca && <HacerIva {...suyos} n={x.n} aFavor={x.aFavor} propuesta={x.propuesta} sinCompensar={x.sinCompensar} /> : x.hechos.length > 0 && (toca && !trimestres.some((y) => y.n > x.n && y.hechos.length) ? <QuitarIva {...suyos} n={x.n} /> : <Pildora tono="correcto">{t('cierre.hecho')}</Pildora>)}
      </li>
    })}</ul>,
    amortizacion: () => <>{d.revision.sinFicha > 0 && <p className="text-aviso"><Link href={`${base}/contabilidad/activos`} className="hover:underline">{t('cierre.sinFicha')}</Link></p>}{!d.amortizacion.length ? <p>{t('cierre.amortizacionBien')}</p> : <><Lista filas={d.amortizacion.map((x) => [x.nombre, x.importe])} />{toca && <div><HacerPaso {...suyos} paso="amortizacion" asientos={d.amortizacion.flatMap((x) => x.tramos.map((y) => asiento(y.fecha, x.nombre, [x.gasto, d.nombres[x.gasto] ?? ''], [x.amortizacion, d.nombres[x.amortizacion] ?? ''], y.importe)))} /></div>}</>}</>,
    existencias: () => (de('existencias').length ? <>{hecho(de('existencias'))}{toca && <div><QuitarPaso {...suyos} paso="existencias" /></div>}</> : <>{!d.compra && !d.existencias.some((x) => x.saldo) && <p className="text-suave">{t('cierre.existenciasNada')}</p>}{toca && <Existencias {...suyos} filas={d.existencias} otras={d.otras} nombres={d.nombres} />}</>),
    deudas: () => (!d.deudas.length ? <p>{t('cierre.deudasBien')}</p> : <><Lista filas={d.deudas.map((x) => [x.nombre, x.importe])} />{toca && <div><HacerPaso {...suyos} paso="deudas" asientos={d.deudas.map((x) => asiento(`${anio}-12-31`, x.nombre, [x.cuentaLargo, d.nombres[x.cuentaLargo] ?? ''], [x.cuentaCorto, d.nombres[x.cuentaCorto] ?? ''], x.importe))} /></div>}</>),
    impuesto: () => (guardado ? <>{cambiado && <Aviso tono="aviso">{t('cierre.impuestoCambiado', { antes: euros(BigInt(guardado.antes)), ahora: euros(d.impuesto.antes) })}</Aviso>}<p>{t('cierre.impuestoHechoTexto', { base: euros(BigInt(guardado.base)), cuota: euros(BigInt(guardado.cuota)) })}{BigInt(guardado.base) < 0n && ` ${t('cierre.impuestoPerdidas')}`}</p>{hecho(de('impuesto'))}{toca && <div><QuitarPaso {...suyos} paso="impuesto" /></div>}</>
      : toca && <Impuesto {...suyos} antes={d.impuesto.antes} adelantado={d.impuesto.adelantado} cuentas={d.impuesto.cuentas} ventas={d.impuesto.ventas} regimen={d.impuesto.regimen} nombres={d.nombres} />),
    titular: () => (d.titular ? <>{proponer([d.titular])}{toca && <div><HacerPaso {...suyos} paso="titular" asientos={[d.titular]} /></div>}</> : <>{de('titular').length ? hecho(de('titular')) : <p>{t('cierre.titularBien')}</p>}{toca && de('titular').length > 0 && <div><QuitarPaso {...suyos} paso="titular" /></div>}</>),
    cierre: () => {
      const r = d.resultado, resumen = <p><strong className="text-lg font-semibold">{t(r > 0n ? 'cierre.ganas' : r < 0n ? 'cierre.pierdes' : 'cierre.igual', { importe: euros(abs(r)), anio })}</strong> <Link href={`${base}/contabilidad/balances?ver=resultado&hasta=${anio}-12-31`} className="text-principal hover:underline">{t('cierre.cuadra')}</Link></p>
      if (d.cerrado) return <>{resumen}{hecho(d.hechos.filter((x) => x.tipo === 'regularizacion'))}<p className="text-sm text-suave">{t('cierre.repartir')}</p></>
      const mes = d.meses.diciembre ? [`${anio}-12`, t('cierre.diciembre', { anio })] : d.meses.enero ? [`${anio + 1}-01`, t('cierre.enero', { anio: anio + 1 })] : null
      const impide = d.anterior ? <Impide texto={t('cierre.antes', { anio: d.anterior })} href={`?anio=${d.anterior}`} enlace={t('cierre.titulo', { anio: d.anterior })} /> : mes ? <Impide texto={mes[1]!} href={`${base}/contabilidad/resumen?mes=${mes[0]}`} enlace={t('cierre.irMes')} /> : porHacer ? <p className="text-aviso">{t('cierre.faltaIva')}</p> : null
      return <>{resumen}{impide ?? <>{proponer(d.propuestas)}{toca && d.propuestas.length > 0 && <div><Cerrar {...suyos} faltan={faltan} /></div>}</>}</>
    },
  }
  return (
    <>
      <Titulo titulo={t('cierre.titulo', { anio })} texto={t('cierre.texto')} ayuda={t('cierre.ayuda')} />
      {anios.length > 1 && <nav aria-label={t('cierre.elegir')} className="flex flex-wrap gap-1">{anios.toReversed().map((x) => <Link key={x.anio} href={`?anio=${x.anio}`} scroll={false} aria-current={x.anio === anio ? 'page' : undefined} aria-label={x.cerrado ? t('cierre.anioCerradoCorto', { anio: x.anio }) : undefined} className={cx('flex min-h-9 items-center gap-1.5 rounded-full px-4 pulsable', x.anio === anio ? 'bg-principal font-semibold text-sobre-principal' : 'text-suave hover:bg-tinte')}>{x.anio}{x.cerrado && <CircleCheck size={14} aria-hidden />}</Link>)}</nav>}
      {d.cerrado && <Panel className="bg-principal text-sobre-principal">
        <div className="flex flex-wrap items-center gap-4"><div className="min-w-0 flex-1 basis-72"><h2 className="text-lg font-semibold">{t('cierre.hechoTitulo', { anio })}</h2><p className="mt-1">{t('cierre.hechoTexto', { siguiente: anio + 1 })}</p>{d.meses.bloqueados === 12 && <p className="mt-2 flex items-center gap-2"><Lock size={15} aria-hidden />{t('cierre.bloqueado')}</p>}</div>
          {cambia && d.meses.bloqueados < 12 && !d.siguienteCerrado && <Deshacer {...suyos} />}{cambia && d.meses.bloqueados < 12 && <Bloquear {...suyos} />}</div>
      </Panel>}
      {!d.terminado && <Aviso tono="aviso">{t('cierre.aunNo', { anio })}</Aviso>}
      <ol className="flex flex-col gap-3">{pasos.map(([k, estado], i) => (
        <li key={`${k}-${estado}`}><details open={!d.cerrado && k === abierto} className="group rounded-panel bg-panel">
          <summary className="flex list-none items-center gap-3.5 rounded-panel px-5 py-4 transition-colors hover:bg-tinte/60 sm:px-6">
            <span aria-hidden className={cx('grid size-7 shrink-0 place-items-center rounded-full text-sm font-semibold tabular-nums', estado === 'hecho' ? 'bg-correcto-fondo text-correcto' : k === abierto ? 'bg-principal text-sobre-principal' : 'bg-tinte text-principal')}>{estado === 'hecho' ? <CircleCheck size={16} /> : i + 1}</span>
            <h2 className="min-w-0 flex-1 text-lg font-semibold">{t(`cierre.p_${k}`)}</h2>
            <Pildora tono={estado === 'hecho' ? 'correcto' : estado === 'nada' ? 'neutro' : 'aviso'}>{t(k === 'cierre' && estado === 'hecho' ? 'cierre.listo' : `cierre.${estado}`)}</Pildora>
          </summary>
          <div className="flex flex-col gap-4 px-5 pb-5 sm:px-6 sm:pb-6"><p className="max-w-prose text-suave">{t(`cierre.d_${k}`, { anio })}</p>{cuerpo[k]()}</div>
        </details></li>
      ))}</ol>
      {d.terminado && <Link href={`${base}/contabilidad/cuentas?anio=${anio}`} className="group flex items-center gap-4 rounded-panel bg-panel p-5 pulsable-suave hover:bg-tinte sm:p-6"><FileText size={20} className="shrink-0 text-principal" aria-hidden /><span className="min-w-0 flex-1"><strong className="block text-lg font-semibold">{t('cierre.verCuentas', { anio })}</strong><span className="text-suave">{t('cierre.verCuentasTexto')}</span></span><Flecha /></Link>}
    </>
  )
}

const Lista = ({ filas }: { filas: [string, bigint][] }) => <ul className="divide-y divide-linea">{filas.map(([nombre, v], i) => <li key={i} className="flex justify-between gap-4 py-2"><span className="min-w-0 break-words">{nombre}</span><span className="font-medium whitespace-nowrap tabular-nums">{euros(v)}</span></li>)}</ul>
const Impide = ({ texto, href, enlace }: { texto: string; href: string; enlace: string }) => <div className="flex flex-col items-start gap-3"><p className="text-aviso">{texto}</p><Link href={href} className={estiloBoton()}>{enlace}</Link></div>
