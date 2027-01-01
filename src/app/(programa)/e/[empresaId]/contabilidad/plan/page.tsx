import { ChevronDown } from 'lucide-react'
import Link from '@/componentes/enlace'
import { Filtros } from '@/componentes/filtros'
import type { Parametros } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { Panel } from '@/componentes/ui'
import { cuadroOficial, listarCuentas } from '@/modulos/contabilidad/servicio'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { AnadirCuenta } from './controles'

export const metadata = { title: t('contabilidad.plan') }

const Cuentas = ({ filas }: { filas: { codigo: string; nombre: string }[] }) => (
  <ul>{filas.map((x) => <li key={x.codigo} className={`flex gap-3 py-1 ${x.codigo.length < 3 ? 'mt-1.5 font-semibold' : ''}`} style={{ paddingLeft: `${(x.codigo.length - 1) * 0.9}rem` }}><span className="tabular-nums">{x.codigo}</span><span className="min-w-0 break-words">{x.nombre}</span></li>)}</ul>
)

export default async function Plan({ params, searchParams }: { params: Promise<{ empresaId: string }>; searchParams: Promise<Parametros> }) {
  const { empresaId } = await params
  const { q } = await searchParams
  const { contexto, empresa, cambia } = await exigirArea(empresaId, 'contabilidad')
  const [propias, oficial] = await Promise.all([listarCuentas(contexto, { q }), cuadroOficial(contexto, q)])
  return (
    <>
      <Titulo titulo={t('contabilidad.plan')} texto={t('contabilidad.planTexto')} ayuda={t('contabilidad.ayudaPlan')}>{cambia && <AnadirCuenta empresaId={empresaId} cifras={empresa.longitudCuenta} />}</Titulo>
      <Panel><Filtros q={q} buscar={t('cuentas.buscar')} /></Panel>
      <Panel>
        <h2 className="mb-1 text-lg font-semibold">{t('cuentas.propias')}</h2>
        {!propias.length && <p className="text-suave">{q ? t('comun.sinResultados') : t('cuentas.vacio')}</p>}
        <ul className="divide-y divide-linea">{propias.map((x) => (
          <li key={x.codigo} className="flex flex-wrap items-center gap-3 py-2"><Link href={`/e/${empresaId}/contabilidad/mayor?cuenta=${x.codigo}`} className="rounded font-medium tabular-nums hover:text-principal hover:underline">{x.codigo}</Link><span className="min-w-0 flex-1 break-words">{x.nombre}</span></li>
        ))}</ul>
      </Panel>
      <Panel>
        <h2 className="mb-1 text-lg font-semibold">{t('cuentas.oficial')} <span className="font-normal text-suave">({t(`cuentas.${empresa.plan}`)})</span></h2>
        {!oficial.length && <p className="text-suave">{t('comun.sinResultados')}</p>}
        {q ? <Cuentas filas={oficial} /> : (
          <div className="divide-y divide-linea">{oficial.filter((g) => g.codigo.length === 1).map((g) => (
            <details key={g.codigo} className="group">
              <summary className="flex list-none items-center gap-3 rounded py-2.5 font-semibold hover:text-principal"><span className="tabular-nums">{g.codigo}</span><span className="min-w-0 flex-1 break-words">{g.nombre}</span><ChevronDown aria-hidden className="size-4 shrink-0 text-suave transition-transform duration-200 group-open:rotate-180" /></summary>
              <div className="pb-3"><Cuentas filas={oficial.filter((x) => x.codigo.length > 1 && x.codigo.startsWith(g.codigo))} /></div>
            </details>
          ))}</div>
        )}
      </Panel>
    </>
  )
}
