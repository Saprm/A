import { ChevronDown } from 'lucide-react'
import Link from '@/componentes/enlace'
import { Filtros } from '@/componentes/filtros'
import { conFiltros, type Parametros } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { cx, Panel, Pildora } from '@/componentes/ui'
import { buscarCuentas } from '@/modulos/contabilidad/buscar'
import { cuadroOficial, listarCuentas, type CuentaLista } from '@/modulos/contabilidad/servicio'
import { importe } from '@/modulos/dinero/calculo'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { AnadirCuenta, CambiarCuenta } from './controles'

export const metadata = { title: t('contabilidad.plan') }

type Nodo = { codigo: string; nombre: string; propia?: CuentaLista; saldo: bigint; hijos: Nodo[] }

/** Las cuentas de la empresa, colgadas de la que les toca en el cuadro oficial. */
function arbol(oficial: { codigo: string; nombre: string }[], propias: CuentaLista[], dejar: (codigo: string, propia: boolean) => boolean): Nodo[] {
  const nodos = new Map<string, Nodo>(oficial.map((x) => [x.codigo, { ...x, nombre: x.codigo.length === 2 ? x.nombre.charAt(0) + x.nombre.slice(1).toLowerCase() : x.nombre, saldo: 0n, hijos: [] }])), raices: Nodo[] = []
  const padre = (codigo: string) => { for (let n = codigo.length - 1; n > 0; n--) { const x = nodos.get(codigo.slice(0, n)); if (x) return x } }
  for (const x of nodos.values()) (padre(x.codigo)?.hijos ?? raices).push(x)
  for (const x of propias) {
    const saldo = x.debe - x.haber
    padre(x.codigo)?.hijos.push({ codigo: x.codigo, nombre: x.nombre, propia: x, saldo, hijos: [] })
    for (let p = padre(x.codigo); p; p = padre(p.codigo)) p.saldo += saldo
  }
  const podar = (lista: Nodo[]): Nodo[] => lista.map((x) => ({ ...x, hijos: podar(x.hijos) })).filter((x) => x.hijos.length || dejar(x.codigo, !!x.propia)).sort((a, b) => a.codigo.localeCompare(b.codigo))
  return podar(raices)
}

export default async function Plan({ params, searchParams }: { params: Promise<{ empresaId: string }>; searchParams: Promise<Parametros> }) {
  const { empresaId } = await params, p = await searchParams, q = p.q?.trim(), todo = p.ver === 'todo'
  const { contexto, empresa, cambia } = await exigirArea(empresaId, 'contabilidad')
  const [propias, oficial] = await Promise.all([listarCuentas(contexto, {}), cuadroOficial(contexto)])
  const opcion = (x: { codigo: string; nombre: string }) => ({ ...x, raiz: x.codigo, usos: 0 })
  const halladas = q ? new Set(buscarCuentas([...propias, ...oficial].map(opcion), q, 80).map((x) => x.codigo)) : null
  // Al mirar solo las que se usan, cada cuenta cuelga de su grupo: menos pulsaciones para llegar
  const nodos = arbol(halladas || todo ? oficial : oficial.filter((x) => x.codigo.length < 3), propias, (codigo, propia) => (halladas ? halladas.has(codigo) : todo || propia))
  const rama = (x: Nodo, hondo: number) => {
    const suya = x.propia, fila = cx('flex items-center gap-2.5 rounded-xl py-1.5 pr-2 pl-[calc(0.5rem+var(--h)*0.6rem)] sm:pl-[calc(0.5rem+var(--h)*1.1rem)]', x.codigo.length === 1 && 'font-semibold'), h = { '--h': hondo } as React.CSSProperties
    const saldo = <span className={cx('shrink-0 text-sm tabular-nums', suya ? 'font-medium' : 'text-suave')}>{x.saldo || suya ? importe(x.saldo) : ''}</span>
    return (
      <li key={x.codigo}>{suya ? (
        <div className={cx(fila, 'relative transition-colors duration-150 hover:bg-tinte')} style={h}><span className="w-3.5 shrink-0" />
          <Link href={`/e/${empresaId}/contabilidad/mayor?cuenta=${x.codigo}`} className="min-w-0 flex-1 rounded break-words after:absolute after:inset-0"><span className="font-medium text-principal tabular-nums">{x.codigo}</span> {x.nombre}</Link>
          {!suya.activa && <Pildora tono="neutro">{t('cuentas.inactiva')}</Pildora>}{saldo}
          {cambia && <CambiarCuenta empresaId={empresaId} codigo={x.codigo} nombre={x.nombre} activa={suya.activa} />}</div>
      ) : x.hijos.length ? (
        <details className="group/rama" open={!!halladas || (!todo && hondo === 0)}>
          <summary className={cx(fila, 'list-none transition-colors duration-150 hover:bg-tinte')} style={h}><ChevronDown size={14} aria-hidden className="shrink-0 -rotate-90 text-suave transition-transform duration-200 [[open]>summary>&]:rotate-0" /><span className="min-w-0 flex-1 break-words"><span className="tabular-nums">{x.codigo}</span> {x.nombre}</span>{saldo}</summary>
          <ul>{x.hijos.map((y) => rama(y, hondo + 1))}</ul>
        </details>
      ) : <div className={cx(fila, 'text-suave')} style={h}><span className="w-3.5 shrink-0" /><span className="min-w-0 flex-1 break-words"><span className="tabular-nums">{x.codigo}</span> {x.nombre}</span></div>}</li>
    )
  }
  return (
    <>
      <Titulo titulo={t('contabilidad.plan')} texto={`${t('contabilidad.planTexto')} ${t(`cuentas.${empresa.plan}`)}.`} ayuda={t('contabilidad.ayudaPlan')}>{cambia && <AnadirCuenta empresaId={empresaId} cifras={empresa.longitudCuenta} />}</Titulo>
      <Panel>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <Filtros q={p.q} buscar={t('cuentas.buscar')} conservar={{ ver: p.ver }} />
          {!q && <nav aria-label={t('cuentas.cuales')} className="flex gap-1 rounded-2xl bg-fondo p-1">{([undefined, 'todo'] as const).map((x) => <Link key={x ?? ''} href={conFiltros(p, { ver: x })} scroll={false} aria-current={(x === 'todo') === todo ? 'page' : undefined} className={cx('flex min-h-9 items-center rounded-xl px-3.5 pulsable', (x === 'todo') === todo ? 'bg-panel font-semibold text-principal shadow-sm' : 'text-suave hover:text-texto')}>{t(x ? 'cuentas.todas' : 'cuentas.uso')}</Link>)}</nav>}
        </div>
        {nodos.length ? <ul key={`${q}${todo}`} className="mt-4 animate-aparecer">{nodos.map((x) => rama(x, 0))}</ul> : <p className="mt-4 text-suave">{t(q ? 'comun.sinResultados' : 'cuentas.vacio')}</p>}
      </Panel>
    </>
  )
}
