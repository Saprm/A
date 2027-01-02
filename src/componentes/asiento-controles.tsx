'use client'
import { Pencil, Tag, Undo2 } from 'lucide-react'
import { useState, useTransition, type ReactNode } from 'react'
import { cambiarIngreso, deshacer, etiquetar } from '@/app/(programa)/e/[empresaId]/contabilidad/asientos/acciones'
import { t } from '@/textos'
import { Autocompletar } from './autocompletar'
import { Confirmar } from './confirmar'
import { Dialogo } from './dialogo'
import { ElegirEtiquetas } from './etiquetas'
import type { Reparto } from '@/modulos/etiquetas/tipos'
import { Girando } from './movimiento'
import { Aviso, Boton } from './ui'

/** Primero lo esencial. Las cuentas, una a una, solo si se piden. */
export function Explicacion({ corto, children }: { corto: ReactNode; children: ReactNode }) {
  const [entero, setEntero] = useState(false)
  return (
    <div className="flex flex-col gap-4">
      {corto}
      {entero && <div className="flex animate-aparecer flex-col gap-4">{children}</div>}
      <Boton aria-expanded={entero} className="self-start" onClick={() => setEntero(!entero)}>{t(entero ? 'asientos.corto' : 'asientos.entero')}</Boton>
    </div>
  )
}

export const Deshacer = ({ empresaId, id, nombre, className }: { empresaId: string; id: string; nombre: string; className: string }) => (
  <Confirmar boton={t('contabilidad.deshacer')} titulo={t('manuales.deshacerTitulo', { nombre: nombre.toLowerCase() })} texto={t('manuales.deshacerTexto')} confirmar={t('contabilidad.deshacer')} accion={() => deshacer(empresaId, id)}
    disparador={<button type="button" className={className} aria-label={`${t('contabilidad.deshacer')} ${nombre}`}><Undo2 size={14} aria-hidden />{t('contabilidad.deshacer')}</button>} />
)

type Opcion = { id: string; codigo: string; nombre: string }
/** En el asiento de una factura emitida solo se elige en qué ingreso va. */
export function CambiarIngreso({ empresaId, asientoId, cuenta, nombre }: { empresaId: string; asientoId: string; cuenta: string; nombre: string }) {
  const [abierto, setAbierto] = useState(false), [texto, setTexto] = useState(''), [elegida, setElegida] = useState<Opcion | null>(null), [error, setError] = useState(''), [pendiente, empezar] = useTransition()
  const guardar = () => empezar(async () => {
    setError('')
    const r = await cambiarIngreso(empresaId, asientoId, cuenta, elegida?.codigo ?? '').catch(() => ({ ok: false, mensaje: t('comun.errorInesperado') }))
    if (r.ok) setAbierto(false); else setError(r.mensaje ?? '')
  })
  return (
    <Dialogo titulo={t('manuales.ingresoTitulo')} descripcion={t('manuales.ingresoTexto', { cuenta: `${cuenta} ${nombre}` })} abierto={abierto} alCambiar={(a) => { setAbierto(a); setTexto(''); setElegida(null); setError('') }}
      disparador={<button type="button" aria-label={t('manuales.ingresoDe', { cuenta })} title={t('manuales.ingresoTitulo')} className="ml-1 inline-grid size-8 pulsable place-items-center rounded-full align-middle text-principal hover:bg-tinte"><Pencil size={13} aria-hidden /></button>}>
      <label htmlFor={`ingreso-${asientoId}`} className="mb-1.5 block font-medium">{t('manuales.ingresoNueva')}</label>
      <Autocompletar<Opcion> id={`ingreso-${asientoId}`} etiqueta={t('manuales.ingresoNueva')} placeholder={t('manuales.ingresoEjemplo')} valor={texto} alEscribir={(v) => { setTexto(v); setElegida(null) }} alElegir={(x) => { setElegida(x); setTexto(`${x.codigo} ${x.nombre}`) }} url={(q) => `/e/${empresaId}/buscar?que=ingresos&q=${encodeURIComponent(q)}`} pintar={(x) => ({ titulo: x.nombre, detalle: x.codigo })} />
      {error && <Aviso tono="error" className="mt-4">{error}</Aviso>}
      {/* Hueco para que la lista de cuentas no quede cortada por el borde */}
      <div className="mt-40 flex flex-wrap justify-end gap-3"><Boton onClick={() => setAbierto(false)}>{t('comun.cancelar')}</Boton><Boton tono="principal" disabled={!elegida || pendiente} onClick={guardar}>{pendiente && <Girando />}{t('comun.guardar')}</Boton></div>
    </Dialogo>
  )
}

/** Las etiquetas no cambian ninguna cifra: se pueden poner también en una factura emitida o en un mes cerrado. */
export const EtiquetasApunte = ({ empresaId, apunte, cuenta, reparto }: { empresaId: string; apunte: number; cuenta: string; reparto: Reparto }) => (
  <ElegirEtiquetas guarda valor={reparto} que={cuenta} alGuardar={async (r) => { const x = await etiquetar(empresaId, apunte, r).catch(() => ({ ok: false, mensaje: t('comun.errorInesperado') })); return x.ok ? undefined : x.mensaje }}
    disparador={<button type="button" aria-label={t('etiquetas.poner', { cuenta })} title={t('etiquetas.elegir')} className="ml-1 inline-grid size-8 pulsable place-items-center rounded-full align-middle text-principal hover:bg-tinte"><Tag size={13} aria-hidden /></button>} />
)
