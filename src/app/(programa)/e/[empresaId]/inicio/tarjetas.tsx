'use client'
import { ArrowDown, ArrowUp, SlidersHorizontal } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Dialogo } from '@/componentes/dialogo'
import { Boton } from '@/componentes/ui'
import { t } from '@/textos'
import { TARJETAS, type Tarjeta } from './orden'

const boton = 'grid size-10 place-items-center rounded-full pulsable hover:bg-tinte disabled:opacity-30'

type Eleccion = { orden: Tarjeta[]; ocultas: Tarjeta[] }
const ANCHAS: readonly Tarjeta[] = ['vencidas', 'proximos', 'pagos', 'porConfirmar']
const recordar = (e: Eleccion) => { document.cookie = `tarjetas=${e.orden.map((x) => (e.ocultas.includes(x) ? `-${x}` : x)).join('.')}; path=/; max-age=31536000; samesite=lax` }

/** Tarjetas de Inicio, en el orden y con las que elija cada persona. Se recuerda en este dispositivo. */
export function Tarjetas({ inicial, contenido }: { inicial: Eleccion; contenido: Partial<Record<Tarjeta, ReactNode>> }) {
  const [{ orden: todas, ocultas }, setE] = useState(inicial)
  // Las que su rol no puede ver, o que aún no tienen nada, no se ofrecen
  const orden = todas.filter((x) => contenido[x])
  const guardar = (e: Eleccion) => { setE(e); recordar(e) }
  const mover = (i: number, a: number) => { const n = [...orden]; [n[i], n[a]] = [n[a]!, n[i]!]; guardar({ orden: [...n, ...todas.filter((x) => !n.includes(x))], ocultas }) }
  return (
    <section aria-labelledby="titulo-tarjetas" className="flex flex-col gap-3">
      <div className="flex items-center gap-3"><h2 id="titulo-tarjetas" className="flex-1 text-lg font-semibold">{t('inicio.tarjetas')}</h2>
        <Dialogo titulo={t('inicio.ordenar')} descripcion={t('inicio.ordenarTexto')} disparador={<Boton tono="discreto"><SlidersHorizontal size={16} aria-hidden />{t('inicio.ordenar')}</Boton>}>
          <ul className="divide-y divide-linea">{orden.map((x, i) => {
            const nombre = t(TARJETAS[x])
            return (
              <li key={x} className="flex items-center gap-1 py-1"><label className="flex min-h-10 flex-1 items-center gap-2.5"><input type="checkbox" className="size-5 accent-principal" checked={!ocultas.includes(x)} aria-label={t('inicio.mostrar', { nombre })} onChange={(e) => guardar({ orden: todas, ocultas: e.target.checked ? ocultas.filter((o) => o !== x) : [...ocultas, x] })} />{nombre}</label>
                <button type="button" className={boton} disabled={i === 0} aria-label={t('inicio.subir', { nombre })} onClick={() => mover(i, i - 1)}><ArrowUp size={16} aria-hidden /></button>
                <button type="button" className={boton} disabled={i === orden.length - 1} aria-label={t('inicio.bajar', { nombre })} onClick={() => mover(i, i + 1)}><ArrowDown size={16} aria-hidden /></button></li>
            )
          })}</ul>
        </Dialogo>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{orden.filter((x) => !ocultas.includes(x)).map((x) => <div key={x} className={ANCHAS.includes(x) ? 'sm:col-span-2' : ''}>{contenido[x]}</div>)}</div>
    </section>
  )
}
