import { CircleCheck, Download, FileText } from 'lucide-react'
import Link from '@/componentes/enlace'
import { Vacio, type Parametros } from '@/componentes/listado'
import { Flecha } from '@/componentes/movimiento'
import { Titulo } from '@/componentes/pagina'
import { Aviso, cx, estiloBoton, Panel, Pildora } from '@/componentes/ui'
import { aniosConAsientos } from '@/modulos/contabilidad/cierre'
import { datosCuentas, mostrarDias, type Tabla } from '@/modulos/contabilidad/cuentas-anuales'
import { importe } from '@/modulos/dinero/calculo'
import { hoy } from '@/modulos/dinero/fechas'
import { exigirCompleta } from '@/modulos/sesion/servicio'
import { t, type ClaveTexto } from '@/textos'
import { AplicarResultado, Textos } from './controles'

export const metadata = { title: t('cierre.verCuentasCorto') }

export default async function Cuentas({ params, searchParams }: { params: Promise<{ empresaId: string }>; searchParams: Promise<Parametros> }) {
  const { empresaId } = await params, p = await searchParams, { contexto, cambia } = await exigirCompleta(empresaId), anios = (await aniosConAsientos(contexto)).filter((x) => x.anio < Number(hoy().slice(0, 4)))
  const anio = anios.find((x) => String(x.anio) === p.anio)?.anio ?? anios[0]?.anio, base = `/e/${empresaId}/contabilidad`
  if (!anio) return <><Titulo titulo={t('cierre.verCuentasCorto')} ayuda={t('memoria.ayuda')} /><Vacio Icono={FileText} titulo={t('memoria.vacio')} texto={t('memoria.vacioTexto')} /></>
  const d = await datosCuentas(contexto, anio), suyos = { empresaId, anio }, primero = d.apartados.find((a) => a.campos.some((c) => !c.valor.trim()))?.id
  return (
    <>
      <Titulo titulo={t('memoria.titulo', { anio })} texto={t('memoria.texto')} ayuda={t('memoria.ayuda')}>
        {/* Un enlace normal: es una descarga */}
        <a href={`${base}/cuentas/pdf?anio=${anio}`} className={estiloBoton({ tono: 'principal' })}><Download size={16} aria-hidden />{t(d.faltan || !d.cerrado ? 'memoria.descargarBorrador' : 'memoria.descargar')}</a>
      </Titulo>
      {anios.length > 1 && <nav aria-label={t('cierre.elegir')} className="flex flex-wrap gap-1">{anios.toReversed().map((x) => <Link key={x.anio} href={`?anio=${x.anio}`} scroll={false} aria-current={x.anio === anio ? 'page' : undefined} className={cx('flex min-h-9 items-center rounded-full px-4 pulsable', x.anio === anio ? 'bg-principal font-semibold text-sobre-principal' : 'text-suave hover:bg-tinte')}>{x.anio}</Link>)}</nav>}
      {!d.cerrado && <Aviso tono="aviso">{t('memoria.sinCerrar', { anio })} <Link href={`${base}/cierre?anio=${anio}`} className="underline">{t('memoria.irCierre')}</Link></Aviso>}
      {d.empresa.plan !== 'pymes' && <Aviso tono="aviso">{t('memoria.planNormal')}</Aviso>}
      <Panel>
        <div className="flex items-baseline justify-between gap-4"><h2 className="text-lg font-semibold">{d.faltan ? t(d.faltan === 1 ? 'memoria.falta' : 'memoria.faltan', { n: d.faltan }) : t('memoria.completa')}</h2><span className="text-suave tabular-nums">{t('memoria.van', { hechos: d.campos - d.faltan, total: d.campos })}</span></div>
        <div aria-hidden className="mt-3 h-2 overflow-hidden rounded-full bg-tinte"><div className="h-full rounded-full bg-principal transition-[width] duration-500" style={{ width: `${((d.campos - d.faltan) / d.campos) * 100}%` }} /></div>
        <p className="mt-3 text-suave">{t('memoria.plazo')}</p>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1">{(['situacion', 'resultado'] as const).map((x) => <Link key={x} href={`${base}/balances?ver=${x}&hasta=${anio}-12-31`} className="group flex items-center gap-1.5 py-1 font-medium text-principal hover:underline">{t('memoria.verCifras', { nombre: t(`balances.${x}`).toLowerCase() })}<Flecha size={15} /></Link>)}</div>
      </Panel>
      <div className="flex flex-col gap-3">
        {d.apartados.map((a, i) => {
          const faltan = a.campos.filter((c) => !c.valor.trim()).length
          return (
            <Seccion key={a.id} titulo={`${a.id === 'firma' ? '' : `${i + 1}. `}${t(`memoria.${a.id}` as ClaveTexto)}`} faltan={faltan} abierta={a.id === primero}>
              {a.tabla && <Cuadro {...a.tabla} />}
              {a.pago && <div className="rounded-xl bg-fondo px-4 py-3"><p className="font-semibold">{t('memoria.pago')}</p><dl className="mt-1 flex gap-8">{([[anio, a.pago.ahora], [anio - 1, a.pago.antes]] as const).map(([k, v]) => <div key={k}><dt className="text-sm text-suave">{k}</dt><dd className="font-medium tabular-nums">{mostrarDias(v) || t('memoria.sinCompras')}</dd></div>)}</dl></div>}
              {cambia ? <Textos {...suyos} campos={a.campos} /> : <dl className="flex flex-col gap-4">{a.campos.map((c) => <div key={c.clave}><dt className="font-medium">{t(`memoria.c_${c.clave}` as ClaveTexto)}</dt><dd className="whitespace-pre-line text-suave">{c.valor || t('memoria.pdfFaltaCorto')}</dd></div>)}</dl>}
            </Seccion>
          )
        })}
        {d.reparto && <Seccion titulo={t('memoria.reparto')} faltan={0}>
          <p className="text-suave">{t('memoria.repartoTexto')}</p>
          {d.base.resultado <= 0n ? <p>{t('memoria.sinBeneficio')}</p> : <><p className="font-medium">{t('memoria.ganancias')}: {importe(d.base.resultado)} €</p>{cambia && <AplicarResultado key={String(d.base.resultado)} {...suyos} valor={d.reparto} resultado={d.base.resultado} minimo={d.minimo} perdidas={d.base.perdidasAnteriores > 0n ? d.base.perdidasAnteriores : 0n} />}</>}
        </Seccion>}
      </div>
    </>
  )
}

const Seccion = ({ titulo, faltan, abierta, children }: { titulo: string; faltan: number; abierta?: boolean; children: React.ReactNode }) => (
  <details open={abierta} className="rounded-panel bg-panel">
    <summary className="flex list-none items-center gap-3 rounded-panel px-5 py-4 transition-colors hover:bg-tinte/60 sm:px-6"><h2 className="min-w-0 flex-1 text-lg font-semibold">{titulo}</h2>{faltan ? <Pildora tono="aviso">{t('memoria.porRellenar', { n: faltan })}</Pildora> : <Pildora tono="correcto"><span className="flex items-center gap-1"><CircleCheck size={14} aria-hidden />{t('memoria.hecho')}</span></Pildora>}</summary>
    <div className="flex flex-col gap-5 px-5 pb-5 sm:px-6 sm:pb-6">{children}</div>
  </details>
)

/** En el móvil el cuadro se desliza hacia un lado. */
function Cuadro({ cabecera, filas, nota }: Tabla) {
  const col = 'py-1.5 pl-4 text-right whitespace-nowrap tabular-nums'
  return (
    <div className="flex flex-col gap-2">
      {filas.length > 0 && <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t('memoria.cuadro')}><table className="w-full text-sm"><thead className="text-suave"><tr><th />{cabecera.map((x) => <th key={x} scope="col" className={cx(col, 'font-medium')}>{x}</th>)}</tr></thead>
        <tbody className="divide-y divide-linea border-y border-linea">{filas.map((f) => <tr key={f.nombre} className={f.fuerte ? 'font-semibold' : ''}><th scope="row" className={cx('min-w-40 py-1.5 text-left', f.fuerte ? 'font-semibold' : 'font-normal')}>{f.nombre}</th>{f.importes.map((v, i) => <td key={i} className={col}>{importe(v)}</td>)}</tr>)}</tbody></table></div>}
      {!filas.length && !nota && <p className="text-suave">{t('memoria.sinTabla')}</p>}
      {nota && <p className="text-sm text-suave">{nota}</p>}
    </div>
  )
}
