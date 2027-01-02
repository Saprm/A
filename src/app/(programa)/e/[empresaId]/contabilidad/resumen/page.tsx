import { ChevronLeft, ChevronRight, Circle, CircleCheck, Lock, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import Link from '@/componentes/enlace'
import type { Parametros } from '@/componentes/listado'
import { Flecha } from '@/componentes/movimiento'
import { Titulo } from '@/componentes/pagina'
import { cx, Panel } from '@/componentes/ui'
import { resumenMes } from '@/modulos/contabilidad/informes'
import { euros } from '@/modulos/dinero/calculo'
import { esFecha, fecha, finMes } from '@/modulos/dinero/fechas'
import { puedeTodo } from '@/modulos/permisos/calculo'
import { exigirArea } from '@/modulos/sesion/servicio'
import { fechaHora, nombreMes, t } from '@/textos'
import { CerrarMes, ReabrirMes } from './controles'

export const metadata = { title: `${t('menu.contabilidad')}: ${t('contabilidad.resumen')}` }

const VISIBLES = 6, abs = (x: bigint) => (x < 0n ? -x : x), mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export default async function Resumen({ params, searchParams }: { params: Promise<{ empresaId: string }>; searchParams: Promise<Parametros> }) {
  const { empresaId } = await params, { mes } = await searchParams
  const { contexto, cambia, rol } = await exigirArea(empresaId, 'contabilidad')
  const r = await resumenMes(contexto, mes && esFecha(`${mes}-01`) ? `${mes}-01` : undefined)
  const base = `/e/${empresaId}`, anio = Number(r.mes.slice(0, 4)), nombre = nombreMes(r.mes), suelto = nombre.split(' ')[0]!, resultado = r.ingresos - r.gastos, v = r.revision
  const entre = `desde=${r.mes}&hasta=${finMes(r.mes)}`, hastaFin = `hasta=${finMes(r.mes)}`
  // Lo que falta primero, y lo comprobado detrás
  const tareas = ([
    [v.gastos, t(v.gastos === 1 ? 'meses.unGasto' : 'meses.gastos', { n: v.gastos }), `${base}/compras/gastos?situacion=borrador&${entre}`],
    [v.ventas, t(v.ventas === 1 ? 'meses.unaFactura' : 'meses.facturas', { n: v.ventas }), `${base}/ventas/facturas?situacion=borrador&${entre}`],
    [v.sinDocumento, t(v.sinDocumento === 1 ? 'meses.unSinDocumento' : 'meses.sinDocumento', { n: v.sinDocumento }), `${base}/compras/gastos?${entre}`],
    ...v.raras.map((x) => [1, t('meses.rara', { cuenta: `${x.codigo} ${x.nombre}`, saldo: euros(x.saldo) }), `${base}/contabilidad/mayor?cuenta=${x.codigo}`] as const),
    [v.pendientes ? 1 : 0, t('meses.pendientes', { importe: euros(abs(v.pendientes)) }), `${base}/contabilidad/mayor?cuenta=555`],
    [v.sinFicha, t(v.sinFicha === 1 ? 'meses.unaSinFicha' : 'meses.sinFicha', { n: v.sinFicha }), `${base}/contabilidad/activos`],
    [v.activos, t(v.activos === 1 ? 'meses.unSinAmortizar' : 'meses.sinAmortizar', { n: v.activos }), `${base}/contabilidad/activos`],
    [v.cuotas, t(v.cuotas === 1 ? 'meses.unaCuota' : 'meses.cuotas', { n: v.cuotas }), `${base}/contabilidad/prestamos`],
    [v.ivaVentas ? 1 : 0, t('meses.ivaVentas', { importe: euros(abs(v.ivaVentas)) }), `${base}/contabilidad/mayor?cuenta=477&${entre}`],
    [v.ivaCompras ? 1 : 0, t('meses.ivaCompras', { importe: euros(abs(v.ivaCompras)) }), `${base}/contabilidad/mayor?cuenta=472&${entre}`],
  ] as [number, string, string][]).filter(([n]) => n)
  const bien = ([[!v.gastos && !v.ventas, 'meses.sinBorradores'], [!v.raras.length, 'meses.sinRaras'], [!v.ivaVentas && !v.ivaCompras, 'meses.ivaBien']] as const).flatMap(([si, x]) => (si ? [x] : []))
  const mayorGasto = r.enQue.reduce((m, x) => (x.importe > m ? x.importe : m), 1n), otros = r.enQue.slice(VISIBLES).reduce((s, x) => s + x.importe, 0n)
  const barras = [...r.enQue.slice(0, VISIBLES), ...(otros ? [{ raiz: '', nombre: t('meses.otrosGastos'), importe: otros }] : [])]
  return (
    <>
      <Titulo titulo={mayuscula(nombre)} texto={r.cerrado ? t('meses.cerradoPor', { nombre: r.cerrado.por, fecha: fechaHora(r.cerrado.en) }) : t('meses.texto')} ayuda={t('meses.ayuda')}>
        {r.cerrado ? puedeTodo(rol, 'ajustes') && <ReabrirMes empresaId={empresaId} mes={r.mes} nombre={nombre} /> : cambia && r.terminado && <CerrarMes empresaId={empresaId} mes={r.mes} nombre={nombre} faltan={tareas.map(([, x]) => x)} />}
      </Titulo>
      <nav aria-label={t('meses.elegir')} className="flex items-center gap-1">
        <Ano href={`?mes=${anio - 1}-12`} nombre={String(anio - 1)}><ChevronLeft size={16} aria-hidden /></Ano>
        <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto p-1">{r.meses.map((m) => {
          const actual = m.mes === r.mes, largo = nombreMes(m.mes)
          return <Link key={m.mes} href={`?mes=${m.mes.slice(0, 7)}`} scroll={false} aria-current={actual ? 'page' : undefined} aria-label={m.cerrado ? t('meses.esCerrado', { mes: largo }) : largo} className={cx('flex min-h-9 flex-1 shrink-0 items-center justify-center gap-1 rounded-full px-3 text-sm pulsable', actual ? 'bg-principal font-semibold text-sobre-principal' : m.hay ? 'font-medium hover:bg-tinte' : 'text-suave hover:bg-tinte')}>{largo.slice(0, 3)}{m.cerrado && <Lock size={11} aria-hidden />}</Link>
        })}</div>
        <Ano href={`?mes=${anio + 1}-01`} nombre={String(anio + 1)}><ChevronRight size={16} aria-hidden /></Ano>
      </nav>
      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        <Link href={`${base}/contabilidad/balances?ver=resultado&${hastaFin}`} className="group col-span-2 rounded-panel bg-principal p-5 text-sobre-principal pulsable lg:col-span-1"><h2>{t('meses.resultado', { mes: suelto })}</h2><p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{euros(resultado)}</p><p className="mt-1 text-sm">{t(resultado < 0n ? 'meses.pierdes' : resultado ? 'meses.ganas' : 'meses.niLoUno')}</p></Link>
        <Cifra href={`${base}/contabilidad/balances?ver=sumas&desde=${r.mes}&${hastaFin}`} titulo={t('meses.ingresos')} valor={r.ingresos} />
        <Cifra href={`${base}/contabilidad/balances?ver=sumas&desde=${r.mes}&${hastaFin}`} titulo={t('meses.gastosMes')} valor={r.gastos} />
        <Cifra className="col-span-2 lg:col-span-1" href={`${base}/contabilidad/mayor?cuenta=477&desde=${r.desdeIva}&${hastaFin}`} titulo={t(r.iva < 0n ? 'meses.ivaFavor' : 'meses.iva')} valor={abs(r.iva)} nota={t('meses.ivaDesde', { fecha: fecha(r.desdeIva) })} />
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-5">
        <Panel className="lg:col-span-3">
          <h2 className="text-lg font-semibold">{t('meses.enQue', { mes: suelto })}</h2>
          {!barras.length ? <p className="mt-2 text-suave">{t('meses.sinGastos')}</p> : <ul className="mt-3 flex flex-col gap-3">{barras.map((x) => (
            <li key={x.raiz}><div className="flex justify-between gap-4"><span className="min-w-0 break-words">{x.nombre}</span><span className="tabular-nums">{euros(x.importe)}</span></div>
              <div aria-hidden className="mt-1 h-1.5 overflow-hidden rounded-full bg-tinte"><div className="barra h-full rounded-full bg-principal" style={{ width: `${x.importe > 0n ? Math.max(1, Math.min(100, Number((x.importe * 100n) / mayorGasto))) : 0}%` }} /></div></li>
          ))}</ul>}
        </Panel>
        <Panel className="lg:col-span-2">
          <h2 className="text-lg font-semibold">{t('meses.pendiente')}</h2>
          <ul className="mt-2 divide-y divide-linea">
            {tareas.map(([, texto, href]) => <li key={texto}><Link href={href} className="group flex items-center gap-2.5 py-2.5 transition-colors hover:text-principal"><Circle size={15} className="shrink-0 text-aviso" aria-hidden /><span className="min-w-0 flex-1 break-words">{texto}</span><Flecha size={16} /></Link></li>)}
            {bien.map((x) => <li key={x} className="flex items-center gap-2.5 py-2.5 text-suave"><CircleCheck size={15} className="shrink-0 text-correcto" aria-hidden />{t(x)}</li>)}
          </ul>
          {r.cerrado && <p className="mt-2 flex items-start gap-2 text-sm text-suave"><Lock size={14} className="mt-0.5 shrink-0" aria-hidden />{t('meses.nada')}</p>}
          {!r.cerrado && !r.terminado && <p className="mt-2 flex items-start gap-2 text-sm text-suave"><TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden />{t('meses.aunNo')}</p>}
        </Panel>
      </div>
    </>
  )
}

const Ano = ({ href, nombre, children }: { href: string; nombre: string; children: ReactNode }) => <Link href={href} scroll={false} aria-label={t('meses.ano', { anio: nombre })} title={nombre} className="grid size-9 shrink-0 pulsable place-items-center rounded-full text-suave hover:bg-tinte">{children}</Link>
const Cifra = ({ href, titulo, valor, nota, className }: { href: string; titulo: string; valor: bigint; nota?: string; className?: string }) => (
  <Link href={href} className={cx('min-w-0 rounded-panel bg-panel p-5 pulsable hover:bg-tinte', className)}><h2 className="text-suave">{titulo}</h2><p className="mt-1 text-xl font-semibold tracking-tight break-words tabular-nums sm:text-2xl">{euros(valor)}</p>{nota && <p className="mt-1 text-sm text-suave">{nota}</p>}</Link>
)
