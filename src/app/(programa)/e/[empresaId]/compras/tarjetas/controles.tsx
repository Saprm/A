'use client'
import { Landmark, Pencil, Plus } from 'lucide-react'
import { useState, useTransition } from 'react'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario } from '@/componentes/formulario'
import { Aviso, Boton, Campo } from '@/componentes/ui'
import { t } from '@/textos'
import { activar, cobrar, guardar } from './acciones'

export function NuevaTarjeta({ empresaId }: { empresaId: string }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <Dialogo titulo={t('tarjetas.nueva')} descripcion={t('tarjetas.nuevaTexto')} abierto={abierto} alCambiar={setAbierto} disparador={<Boton tono="principal"><Plus size={16} aria-hidden />{t('tarjetas.nueva')}</Boton>}>
      <Formulario accion={guardar.bind(null, empresaId, null)} boton={t('tarjetas.crear')} alTerminar={() => setAbierto(false)}>{(r) => <Campo nombre="nombre" etiqueta={t('tarjetas.nombre')} placeholder={t('tarjetas.nombreEjemplo')} autoComplete="off" defaultValue={r.valores?.nombre} error={r.errores?.nombre} />}</Formulario>
    </Dialogo>
  )
}

export function CambiarTarjeta({ empresaId, id, nombre, activa }: { empresaId: string; id: string; nombre: string; activa: boolean }) {
  const [abierto, setAbierto] = useState(false), [fallo, setFallo] = useState(''), [pendiente, empezar] = useTransition()
  const alternar = () => empezar(async () => { const r = await activar(empresaId, id, !activa).catch(() => ({ mensaje: t('comun.errorInesperado') })); if (r.mensaje) setFallo(r.mensaje); else setAbierto(false) })
  return (
    <Dialogo titulo={t('tarjetas.cambiar', { nombre })} abierto={abierto} alCambiar={(a) => { setAbierto(a); setFallo('') }} disparador={<button type="button" aria-label={t('tarjetas.cambiar', { nombre })} className="grid size-10 shrink-0 pulsable place-items-center rounded-full text-suave hover:bg-tinte hover:text-principal"><Pencil size={15} aria-hidden /></button>}>
      <Formulario accion={guardar.bind(null, empresaId, id)} boton={t('comun.guardar')} alTerminar={() => setAbierto(false)}>{(r) => <Campo id={`tarjeta-${id}`} nombre="nombre" etiqueta={t('tarjetas.nombre')} autoComplete="off" defaultValue={r.valores?.nombre ?? nombre} error={r.errores?.nombre} />}</Formulario>
      <div className="mt-5 border-t border-linea pt-4"><p className="mb-3 text-suave">{t(activa ? 'tarjetas.desactivarTexto' : 'tarjetas.activarTexto')}</p><Boton disabled={pendiente} onClick={alternar}>{t(activa ? 'cuentas.desactivar' : 'cuentas.activar')}</Boton></div>
      {fallo && <Aviso tono="error" className="mt-4">{fallo}</Aviso>}
    </Dialogo>
  )
}

/** El recibo mensual de la tarjeta. */
export function CobrarTarjeta({ empresaId, id, nombre, debe, sugerido, hoy }: { empresaId: string; id: string; nombre: string; debe: string; sugerido: string; hoy: string }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <Dialogo titulo={t('tarjetas.cobrarTitulo', { nombre })} descripcion={t('tarjetas.cobrarTexto', { importe: debe })} abierto={abierto} alCambiar={setAbierto} disparador={<Boton aria-label={`${t('tarjetas.cobrar')}: ${nombre}`}><Landmark size={16} aria-hidden />{t('tarjetas.cobrar')}</Boton>}>
      <Formulario accion={cobrar.bind(null, empresaId, id)} boton={t('comun.guardar')} alTerminar={() => setAbierto(false)}>{(r) => {
        const v = r.valores ?? { importe: sugerido, fecha: hoy }
        return <><Campo nombre="importe" etiqueta={t('cobros.importe')} inputMode="decimal" autoComplete="off" defaultValue={v.importe} error={r.errores?.importe} /><Campo nombre="fecha" etiqueta={t('tarjetas.fecha')} type="date" max={hoy} defaultValue={v.fecha} error={r.errores?.fecha} /></>
      }}</Formulario>
    </Dialogo>
  )
}
