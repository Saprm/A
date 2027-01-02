'use client'
import { Percent, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Dialogo } from '@/componentes/dialogo'
import { useGrupos } from '@/componentes/etiquetas'
import { Boton, cx, estiloEntrada } from '@/componentes/ui'
import { D, leerNumero, numero } from '@/modulos/dinero/calculo'
import { t } from '@/textos'

let clave = 0
const parte = (pct = '') => ({ k: ++clave, pct, etiqueta: '' })
const leer = (v: string) => { const n = leerNumero(v || '0'); return n && n.gte(0) && n.lte(100) && n.decimalPlaces() <= 2 ? n : null }

/** Parte el gasto por porcentajes que tienen que sumar 100. */
export function RepartirPorcentaje({ alRepartir }: { alRepartir: (partes: { peso: bigint; etiqueta: string; /** Las demás del mismo grupo: no pueden ir las dos en la línea. */ grupo: string[] }[]) => void }) {
  const [abierto, setAbierto] = useState(false), [partes, setPartes] = useState(() => [parte('50'), parte('50')])
  const grupos = useGrupos(), suyo = (id: string) => grupos.find((g) => g.etiquetas.some((e) => e.id === id))?.etiquetas.map((e) => e.id) ?? []
  const leidos = partes.map((p) => leer(p.pct)), suma = leidos.reduce<InstanceType<typeof D>>((s, n) => s.plus(n ?? 0), new D(0)), bien = suma.eq(100) && leidos.every((n) => n?.gt(0))
  const cambiar = (k: number, x: { pct?: string; etiqueta?: string }) => setPartes((a) => a.map((p) => (p.k === k ? { ...p, ...x } : p)))
  return (
    <Dialogo titulo={t('compras.porcentaje')} descripcion={t('compras.porcentajeTexto')} abierto={abierto} alCambiar={(a) => { setAbierto(a); if (a) setPartes([parte('50'), parte('50')]) }} disparador={<Boton><Percent size={16} aria-hidden />{t('compras.porcentaje')}</Boton>}>
      <div className="grid grid-cols-[5.5rem_1fr_2.5rem] items-center gap-2">
        <span className="text-sm text-suave" aria-hidden>{t('compras.porcentajePct')}</span><span className="col-span-2 text-sm text-suave" aria-hidden>{grupos.length > 0 && t('compras.porcentajePara')}</span>
        {partes.map((p, i) => <div key={p.k} className="col-span-3 grid animate-aparecer grid-cols-subgrid items-center">
          <input aria-label={t('compras.porcentajeParte', { n: i + 1 })} inputMode="decimal" autoComplete="off" value={p.pct} aria-invalid={leidos[i] ? undefined : true} onChange={(e) => cambiar(p.k, { pct: e.target.value })} className={cx(estiloEntrada, 'text-right tabular-nums')} />
          {grupos.length ? <select aria-label={t('compras.porcentajeEtiqueta', { n: i + 1 })} value={p.etiqueta} onChange={(e) => cambiar(p.k, { etiqueta: e.target.value })} className={estiloEntrada}><option value="">{t('etiquetas.ninguna')}</option>{grupos.map((g) => <optgroup key={g.id} label={g.nombre}>{g.etiquetas.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</optgroup>)}</select> : <span aria-hidden>%</span>}
          {partes.length > 2 ? <button type="button" aria-label={t('compras.porcentajeQuitar', { n: i + 1 })} onClick={() => setPartes((a) => a.filter((x) => x.k !== p.k))} className="grid size-10 place-items-center rounded-full text-suave pulsable hover:bg-tinte hover:text-error"><Trash2 size={16} aria-hidden /></button> : <span />}
        </div>)}
      </div>
      {!suma.eq(100) && <p role="status" className="mt-3 text-sm font-medium text-aviso">{t('compras.porcentajeSuma', { suma: numero(suma) })}</p>}
      <div className="mt-5 flex flex-wrap justify-between gap-3">
        <Boton disabled={partes.length >= 10} onClick={() => setPartes((a) => [...a, parte(suma.lt(100) ? numero(new D(100).minus(suma)) : '')])}><Plus size={16} aria-hidden />{t('compras.porcentajeMas')}</Boton>
        <Boton tono="principal" disabled={!bien} onClick={() => { alRepartir(partes.map((p, i) => ({ peso: BigInt(leidos[i]!.times(100).toFixed(0)), etiqueta: p.etiqueta, grupo: suyo(p.etiqueta) }))); setAbierto(false) }}>{t('compras.porcentajeHacer')}</Boton>
      </div>
    </Dialogo>
  )
}
