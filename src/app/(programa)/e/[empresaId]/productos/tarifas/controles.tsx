'use client'
import { Trash2 } from 'lucide-react'
import { useState, useTransition } from 'react'
import { Autocompletar } from '@/componentes/autocompletar'
import { Confirmar } from '@/componentes/confirmar'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario } from '@/componentes/formulario'
import { Boton, Campo } from '@/componentes/ui'
import { t } from '@/textos'
import { guardar, precio, quitar, sinPrecio } from './acciones'

export function FormularioTarifa({ empresaId, id, inicial = {} }: { empresaId: string; id?: string; inicial?: Record<string, string> }) {
  return (
    <Formulario accion={guardar.bind(null, empresaId, id ?? null)} boton={t(id ? 'comun.guardar' : 'tarifas.crear')}>
      {(r) => { const v = r.valores ?? inicial; return (
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo nombre="nombre" etiqueta={t('tarifas.nombre')} required autoComplete="off" defaultValue={v.nombre} error={r.errores?.nombre} />
          <Campo nombre="descuento" etiqueta={t('tarifas.descuento')} ayuda={t('tarifas.descuentoAyuda')} inputMode="decimal" autoComplete="off" defaultValue={v.descuento ?? '0'} error={r.errores?.descuento} />
        </div>
      ) }}
    </Formulario>
  )
}

export function NuevaTarifa({ empresaId }: { empresaId: string }) {
  return <Dialogo titulo={t('tarifas.nueva')} descripcion={t('tarifas.ayuda')} disparador={<Boton tono="principal">{t('tarifas.nueva')}</Boton>}><FormularioTarifa empresaId={empresaId} /></Dialogo>
}

export function PonerPrecio({ empresaId, tarifaId }: { empresaId: string; tarifaId: string }) {
  const [producto, setProducto] = useState({ id: '', nombre: '' })
  return (
    <Formulario accion={precio.bind(null, empresaId, tarifaId)} boton={t('tarifas.poner')} alTerminar={() => setProducto({ id: '', nombre: '' })}>
      {(r) => (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2"><label htmlFor="producto" className="mb-1.5 block font-medium">{t('tarifas.producto')}</label>
            <Autocompletar<{ id: string; nombre: string; verPrecio: string }> id="producto" etiqueta={t('tarifas.producto')} placeholder={t('tarifas.buscar')} valor={producto.nombre} invalido={!!r.errores?.productoId}
              url={(q) => `/e/${empresaId}/buscar?que=productos&q=${encodeURIComponent(q)}`} pintar={(x) => ({ titulo: x.nombre, detalle: `${x.verPrecio} €` })} alEscribir={(nombre) => setProducto({ id: '', nombre })} alElegir={(x) => setProducto({ id: x.id, nombre: x.nombre })} />
            {r.errores?.productoId && <p className="mt-1.5 animate-temblar text-sm font-medium text-error">{r.errores.productoId}</p>}
            <input type="hidden" name="productoId" value={producto.id} /></div>
          <Campo nombre="precio" etiqueta={t('tarifas.precio')} inputMode="decimal" autoComplete="off" defaultValue={r.valores?.precio} error={r.errores?.precio} />
        </div>
      )}
    </Formulario>
  )
}

export function QuitarPrecio({ empresaId, id, nombre }: { empresaId: string; id: string; nombre: string }) {
  const [pendiente, empezar] = useTransition()
  return <button type="button" disabled={pendiente} aria-label={t('tarifas.quitarPrecio', { nombre })} onClick={() => empezar(() => sinPrecio(empresaId, id))} className="grid size-10 place-items-center rounded-full text-suave pulsable hover:bg-tinte hover:text-error disabled:opacity-60"><Trash2 size={16} aria-hidden /></button>
}

export function QuitarTarifa({ empresaId, id, nombre }: { empresaId: string; id: string; nombre: string }) {
  return <Confirmar boton={t('tarifas.quitar')} titulo={t('tarifas.quitarTitulo', { nombre })} texto={t('tarifas.quitarTexto')} confirmar={t('tarifas.quitar')} accion={() => quitar(empresaId, id)} />
}
