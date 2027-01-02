'use client'
import { Tag } from 'lucide-react'
import { createContext, useContext, useState, useTransition, type ReactNode } from 'react'
import { D, leerNumero, numero, paraEditar } from '@/modulos/dinero/calculo'
import type { GrupoEtiquetas, Reparto } from '@/modulos/etiquetas/tipos'
import { t } from '@/textos'
import { Dialogo } from './dialogo'
import { Girando } from './movimiento'
import { Aviso, Boton, cx, estiloEntrada } from './ui'

const Grupos = createContext<GrupoEtiquetas[]>([])
/** Los grupos de la empresa abierta, para no pedirlos en cada pantalla. */
export const ConEtiquetas = ({ grupos, children }: { grupos: GrupoEtiquetas[]; children: ReactNode }) => <Grupos value={grupos}>{children}</Grupos>
/** Solo lo que se puede elegir: un grupo sin etiquetas activas no sale. */
export const useGrupos = () => useContext(Grupos).map((g) => ({ ...g, etiquetas: g.etiquetas.filter((e) => e.activa) })).filter((g) => g.etiquetas.length)

export function PildorasEtiquetas({ reparto, className }: { reparto: Reparto; className?: string }) {
  const nombres = new Map(useContext(Grupos).flatMap((g) => g.etiquetas.map((e) => [e.id, e.nombre])))
  if (!reparto.length) return null
  return <span className={cx('flex flex-wrap gap-1.5', className)}>{reparto.map((x) => <span key={x.etiqueta} className="inline-block animate-aparecer rounded-full bg-tinte px-2.5 py-0.5 text-sm font-medium break-words text-principal">{nombres.get(x.etiqueta)}{Number(x.pct) !== 100 && ` ${numero(x.pct)} %`}</span>)}</span>
}

type Eleccion = { varias: boolean; una: string; partes: Record<string, string> }
type Props = { valor: Reparto; /** De qué son, para quien no ve la pantalla. */ que: string; /** Lo que devuelve es el fallo, si lo hay. */ alGuardar: (r: Reparto) => void | Promise<string | undefined>; disparador?: ReactNode; /** Se guarda en el momento, no con el resto de la pantalla. */ guarda?: boolean }

/** Una etiqueta de cada grupo, o varias con su porcentaje. Si la empresa no usa etiquetas, no sale nada. */
export function ElegirEtiquetas({ valor, que, alGuardar, disparador, guarda }: Props) {
  const todos = useContext(Grupos), activos = useGrupos(), [abierto, setAbierto] = useState(false), [fallo, setFallo] = useState(''), [pendiente, empezar] = useTransition()
  // Una que se desactivó después sigue saliendo donde ya estaba puesta
  const grupos = todos.map((g) => ({ ...g, etiquetas: g.etiquetas.filter((e) => e.activa || valor.some((x) => x.etiqueta === e.id)) })).filter((g) => g.etiquetas.length)
  const inicio = () => Object.fromEntries(grupos.map((g) => { const suyas = valor.filter((x) => g.etiquetas.some((e) => e.id === x.etiqueta)); return [g.id, { varias: suyas.length > 1, una: suyas[0]?.etiqueta ?? '', partes: Object.fromEntries(suyas.map((x) => [x.etiqueta, paraEditar(x.pct)])) }] })) as Record<string, Eleccion>
  const [d, setD] = useState(inicio)
  if (!activos.length && !valor.length) return null
  const poner = (g: string, x: Partial<Eleccion>) => { setFallo(''); setD((a) => ({ ...a, [g]: { ...a[g]!, ...x } })) }
  const leer = (v?: string) => { const n = leerNumero(v || '0'); return n && n.gte(0) && n.lte(100) && n.decimalPlaces() <= 2 ? n : null }
  const suma = (e: Eleccion) => Object.values(e.partes).reduce<InstanceType<typeof D>>((s, v) => s.plus(leer(v) ?? 0), new D(0))
  const mal = (e?: Eleccion) => !!e?.varias && (Object.values(e.partes).some((v) => !leer(v)) || !(suma(e).eq(100) || suma(e).isZero()))
  const nuevo = (): Reparto => grupos.flatMap((g) => { const e = d[g.id]; return !e ? [] : e.varias ? Object.entries(e.partes).flatMap(([etiqueta, v]) => (leer(v)?.gt(0) ? [{ etiqueta, pct: leer(v)!.toString() }] : [])) : e.una ? [{ etiqueta: e.una, pct: '100' }] : [] })
  const aceptar = () => empezar(async () => { const x = await alGuardar(nuevo()); if (x) setFallo(x); else setAbierto(false) })
  return (
    <Dialogo titulo={t('etiquetas.elegir')} descripcion={t('etiquetas.elegirTexto')} abierto={abierto} alCambiar={(a) => { if (a) setD(inicio()); setFallo(''); setAbierto(a) }}
      disparador={disparador ?? <button type="button" aria-label={t('etiquetas.elegirDe', { que })} className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-principal pulsable hover:bg-tinte"><Tag size={14} aria-hidden />{t(valor.length ? 'etiquetas.elegir' : 'etiquetas.anadir')}</button>}>
      <div className="flex flex-col gap-5">{grupos.map((g) => {
        const e = d[g.id] ?? { varias: false, una: '', partes: {} }
        return (
          <fieldset key={g.id}><legend className="mb-1.5 font-medium">{g.nombre}</legend>
            {!e.varias ? <select aria-label={g.nombre} value={e.una} onChange={(x) => poner(g.id, { una: x.target.value })} className={estiloEntrada}><option value="">{t('etiquetas.ninguna')}</option>{g.etiquetas.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select>
              : <div className="flex animate-aparecer flex-col gap-2">{g.etiquetas.map((x) => (
                  <label key={x.id} className="flex items-center gap-3"><span className="min-w-0 flex-1 break-words">{x.nombre}</span><input aria-label={t('etiquetas.parte', { etiqueta: x.nombre })} inputMode="decimal" autoComplete="off" value={e.partes[x.id] ?? ''} aria-invalid={leer(e.partes[x.id]) ? undefined : true} onChange={(y) => poner(g.id, { partes: { ...e.partes, [x.id]: y.target.value } })} className={cx(estiloEntrada, 'w-24 text-right tabular-nums')} /><span aria-hidden>%</span></label>
                ))}
                  {!suma(e).eq(100) && <p role="status" className={cx('text-sm font-medium', mal(e) ? 'text-aviso' : 'text-suave')}>{t('etiquetas.suma', { suma: numero(suma(e)) })}</p>}</div>}
            {g.etiquetas.length > 1 && <button type="button" onClick={() => poner(g.id, e.varias ? { varias: false, una: '' } : { varias: true, partes: e.una ? { [e.una]: '100' } : {} })} className="mt-1 min-h-9 rounded-full px-3 text-sm font-medium text-principal pulsable hover:bg-tinte">{t(e.varias ? 'etiquetas.una' : 'etiquetas.varias')}</button>}
          </fieldset>
        )
      })}</div>
      {fallo && <Aviso tono="error" className="mt-4">{fallo}</Aviso>}
      <div className="mt-6 flex flex-wrap justify-end gap-3"><Boton onClick={() => setAbierto(false)}>{t('comun.cancelar')}</Boton><Boton tono="principal" disabled={pendiente || grupos.some((g) => mal(d[g.id]))} onClick={aceptar}>{pendiente && <Girando />}{t(guarda ? 'etiquetas.guardar' : 'etiquetas.hecho')}</Boton></div>
    </Dialogo>
  )
}
