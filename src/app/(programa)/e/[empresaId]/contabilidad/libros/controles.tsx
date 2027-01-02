'use client'
import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Autocompletar } from '@/componentes/autocompletar'
import { Confirmar } from '@/componentes/confirmar'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario } from '@/componentes/formulario'
import { Boton, Campo } from '@/componentes/ui'
import { t } from '@/textos'
import { ingreso, provision, quitar } from './acciones'

export function NuevaProvision({ empresaId, hoy }: { empresaId: string; hoy: string }) {
  const [abierto, setAbierto] = useState(false), [cliente, setCliente] = useState({ id: '', nombre: '' })
  return (
    <Dialogo titulo={t('libros.nuevaProvision')} descripcion={t('libros.provisionTexto')} abierto={abierto} alCambiar={(x) => { setAbierto(x); setCliente({ id: '', nombre: '' }) }} disparador={<Boton tono="principal"><Plus size={16} aria-hidden />{t('libros.nuevaProvision')}</Boton>}>
      <Formulario accion={provision.bind(null, empresaId)} boton={t('libros.guardar')} alTerminar={() => setAbierto(false)}>{(r) => <>
        <div><label htmlFor="cliente" className="mb-1.5 block font-medium">{t('libros.cliente')}</label>
          <Autocompletar<{ id: string; nombre: string; nif: string | null }> id="cliente" etiqueta={t('libros.cliente')} placeholder={t('ventas.buscarCliente')} valor={cliente.nombre} url={(q) => `/e/${empresaId}/buscar?que=clientes&q=${encodeURIComponent(q)}`} pintar={(x) => ({ titulo: x.nombre, detalle: x.nif ?? undefined })} alEscribir={(nombre) => setCliente({ id: '', nombre })} alElegir={setCliente} />
          <input type="hidden" name="contactoId" value={cliente.id} />{r.errores?.contactoId && <p role="alert" className="mt-1.5 text-sm font-medium text-error">{r.errores.contactoId}</p>}</div>
        <div className="grid gap-4 sm:grid-cols-2"><Comunes r={r} hoy={hoy} concepto={t('libros.para')} /><Campo nombre="factura" etiqueta={t('libros.conFactura')} opcional autoComplete="off" className="sm:col-span-2" defaultValue={r.valores?.factura} error={r.errores?.factura} /></div>
      </>}</Formulario>
    </Dialogo>
  )
}

export function NuevoIngreso({ empresaId, hoy }: { empresaId: string; hoy: string }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <Dialogo titulo={t('libros.nuevoIngreso')} descripcion={t('libros.ingresoTexto')} abierto={abierto} alCambiar={setAbierto} disparador={<Boton><Plus size={16} aria-hidden />{t('libros.nuevoIngreso')}</Boton>}>
      <Formulario accion={ingreso.bind(null, empresaId)} boton={t('libros.guardar')} alTerminar={() => setAbierto(false)}>{(r) => (
        <div className="grid gap-4 sm:grid-cols-2"><Campo nombre="tipo" etiqueta={t('libros.que')} className="sm:col-span-2" defaultValue={r.valores?.tipo ?? 'subvencion'}>{(['subvencion', 'otro'] as const).map((x) => <option key={x} value={x}>{t(`libros.${x}`)}</option>)}</Campo><Comunes r={r} hoy={hoy} concepto={t('libros.concepto')} /></div>
      )}</Formulario>
    </Dialogo>
  )
}

const Comunes = ({ r, hoy, concepto }: { r: { errores?: Record<string, string>; valores?: Record<string, string> }; hoy: string; concepto: string }) => <>
  <Campo nombre="fecha" type="date" etiqueta={t('libros.fecha')} defaultValue={r.valores?.fecha ?? hoy} max={hoy} error={r.errores?.fecha} />
  <Campo nombre="importe" etiqueta={t('libros.importe')} inputMode="decimal" autoComplete="off" defaultValue={r.valores?.importe} error={r.errores?.importe} />
  <Campo nombre="concepto" etiqueta={concepto} autoComplete="off" className="sm:col-span-2" defaultValue={r.valores?.concepto} error={r.errores?.concepto} />
</>

export const Quitar = ({ empresaId, que, id, nombre }: { empresaId: string; que: 'provision' | 'ingreso'; id: string; nombre: string }) => <Confirmar boton={t('libros.quitar')} titulo={t('libros.quitarTitulo')} texto={t('libros.quitarTexto')} confirmar={t('libros.quitar')} accion={() => quitar(empresaId, que, id)} disparador={<button type="button" aria-label={`${t('libros.quitar')}: ${nombre}`} title={t('libros.quitar')} className="relative z-10 grid size-9 place-items-center rounded-full text-suave pulsable hover:bg-tinte hover:text-error"><Trash2 size={15} aria-hidden /></button>} />
