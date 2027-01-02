'use client'
import { useState } from 'react'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario } from '@/componentes/formulario'
import { Campo, estiloEntrada } from '@/componentes/ui'
import type { TipoEmpleado } from '@/modulos/compras/tipos'
import { t } from '@/textos'
import { guardarPersona } from '../devolver/acciones'

export type Personas = { /** Solo accede a lo suyo: es siempre él. */ propio: boolean; tipos: TipoEmpleado[]; lista: { id: string; nombre: string }[]; /** Tarjetas de crédito con las que se puede haber pagado. */ tarjetas: TarjetaPago[] }
export type TarjetaPago = { id: string; nombre: string; activa: boolean }

export function CamposPersona({ r, tipos, inicial }: { r: { valores?: Record<string, string>; errores?: Record<string, string> }; tipos: TipoEmpleado[]; inicial?: { nombre: string; tipo: string } }) {
  const v: Record<string, string | undefined> = r.valores ?? inicial ?? {}
  return <>
    <Campo id="persona-nombre" nombre="nombre" etiqueta={t('devolver.nombre')} defaultValue={v.nombre} error={r.errores?.nombre} autoComplete="off" />
    <Campo id="persona-tipo" nombre="tipo" etiqueta={t('devolver.tipo')} defaultValue={v.tipo} error={r.errores?.tipo}>{tipos.map((x) => <option key={x} value={x}>{t(`tiposEmpleado.${x}`)}</option>)}</Campo>
  </>
}

const OTRA = 'otra'
/** La persona a la que se le debe el dinero, con la posibilidad de añadirla sin salir de aquí. */
export function ElegirPersona({ empresaId, etiqueta, personas, valor, alElegir }: { empresaId: string; etiqueta: string; personas: Personas; valor: string | null; alElegir: (id: string | null) => void }) {
  const [lista, setLista] = useState(personas.lista), [abierto, setAbierto] = useState(false)
  return (
    <div>
      <label htmlFor="persona" className="mb-1.5 block font-medium">{etiqueta}</label>
      <select id="persona" value={valor ?? ''} className={estiloEntrada} onChange={(e) => { if (e.target.value === OTRA) setAbierto(true); else alElegir(e.target.value || null) }}>
        <option value="">{t('compras.elegirPersona')}</option>{lista.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}<option value={OTRA}>{t('compras.otraPersona')}</option>
      </select>
      <Dialogo titulo={t('devolver.nueva')} abierto={abierto} alCambiar={setAbierto}>
        <Formulario accion={guardarPersona.bind(null, empresaId, null)} boton={t('devolver.crear')} alTerminar={(r) => { const suya = { id: r.creado!.id, nombre: r.valores!.nombre! }; setLista((a) => [...a, suya]); setAbierto(false); alElegir(suya.id) }}>{(r) => <CamposPersona r={r} tipos={personas.tipos} />}</Formulario>
      </Dialogo>
    </div>
  )
}
