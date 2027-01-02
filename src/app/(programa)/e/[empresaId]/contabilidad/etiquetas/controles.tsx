'use client'
import { Pencil, Plus } from 'lucide-react'
import { useState, useTransition, type ReactNode } from 'react'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario, type Accion, type Resultado } from '@/componentes/formulario'
import { Aviso, Boton, Campo } from '@/componentes/ui'
import { t } from '@/textos'
import { activar, borrar, guardar, nuevoGrupo, quitarGrupo, renombrarGrupo } from './acciones'

const lapiz = (nombre: string) => <button type="button" aria-label={nombre} title={nombre} className="inline-grid size-9 shrink-0 pulsable place-items-center rounded-full align-middle text-suave hover:bg-tinte hover:text-principal"><Pencil size={14} aria-hidden /></button>

function ConNombre({ titulo, accion, boton, nombre, disparador, children }: { titulo: string; accion: Accion; boton: string; nombre?: string; disparador: ReactNode; /** Lo demás que se puede hacer, debajo. */ children?: (hacer: (fn: () => Promise<Resultado>) => void, pendiente: boolean) => ReactNode }) {
  const [abierto, setAbierto] = useState(false), [fallo, setFallo] = useState(''), [pendiente, empezar] = useTransition()
  const hacer = (fn: () => Promise<Resultado>) => empezar(async () => { const r = await fn().catch((): Resultado => ({ mensaje: t('comun.errorInesperado') })); if (r.ok) setAbierto(false); else setFallo(r.mensaje ?? '') })
  return (
    <Dialogo titulo={titulo} abierto={abierto} alCambiar={(a) => { setAbierto(a); setFallo('') }} disparador={disparador}>
      <Formulario accion={accion} boton={boton} alTerminar={() => setAbierto(false)}>{(r) => <Campo nombre="nombre" etiqueta={t('etiquetas.nombre')} autoComplete="off" defaultValue={r.valores?.nombre ?? nombre} error={r.errores?.nombre} />}</Formulario>
      {children?.(hacer, pendiente)}
      {fallo && <Aviso tono="error" className="mt-4">{fallo}</Aviso>}
    </Dialogo>
  )
}

export function NuevoGrupo({ empresaId }: { empresaId: string }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <Dialogo titulo={t('etiquetas.nuevoGrupo')} abierto={abierto} alCambiar={setAbierto} disparador={<Boton tono="principal"><Plus size={16} aria-hidden />{t('etiquetas.nuevoGrupo')}</Boton>}>
      <Formulario accion={nuevoGrupo.bind(null, empresaId)} boton={t('etiquetas.crearGrupo')} alTerminar={() => setAbierto(false)}>{(r) => <><Campo nombre="nombre" etiqueta={t('etiquetas.grupoNombre')} placeholder={t('etiquetas.grupoEjemplo')} autoComplete="off" defaultValue={r.valores?.nombre} error={r.errores?.nombre} /><Campo nombre="etiquetas" etiqueta={t('etiquetas.grupoEtiquetas')} ayuda={t('etiquetas.grupoEtiquetasAyuda')} autoComplete="off" defaultValue={r.valores?.etiquetas} error={r.errores?.etiquetas} /></>}</Formulario>
    </Dialogo>
  )
}
export const NuevaEtiqueta = ({ empresaId, grupoId, grupo }: { empresaId: string; grupoId: string; grupo: string }) => <ConNombre titulo={t('etiquetas.nuevaEn', { grupo })} accion={guardar.bind(null, empresaId, grupoId, null)} boton={t('etiquetas.crear')} disparador={<Boton aria-label={t('etiquetas.nuevaEn', { grupo })}><Plus size={16} aria-hidden />{t('etiquetas.nueva')}</Boton>} />
export const CambiarGrupo = ({ empresaId, id, nombre }: { empresaId: string; id: string; nombre: string }) => (
  <ConNombre titulo={t('etiquetas.cambiarGrupo', { nombre })} accion={renombrarGrupo.bind(null, empresaId, id)} boton={t('comun.guardar')} nombre={nombre} disparador={lapiz(t('etiquetas.cambiarGrupo', { nombre }))}>{(hacer, pendiente) => <div className="mt-5 border-t border-linea pt-4"><p className="mb-3 text-suave">{t('etiquetas.borrarGrupoTexto')}</p><Boton tono="peligro" disabled={pendiente} onClick={() => hacer(() => quitarGrupo(empresaId, id))}>{t('etiquetas.borrar')}</Boton></div>}</ConNombre>
)
export const CambiarEtiqueta = ({ empresaId, grupoId, id, nombre, activa }: { empresaId: string; grupoId: string; id: string; nombre: string; activa: boolean }) => (
  <ConNombre titulo={t('etiquetas.cambiar', { nombre })} accion={guardar.bind(null, empresaId, grupoId, id)} boton={t('comun.guardar')} nombre={nombre} disparador={lapiz(t('etiquetas.cambiar', { nombre }))}>{(hacer, pendiente) => <div className="mt-5 border-t border-linea pt-4"><p className="mb-3 text-suave">{t(activa ? 'etiquetas.desactivarTexto' : 'etiquetas.activarTexto')}</p><div className="flex flex-wrap gap-2.5"><Boton disabled={pendiente} onClick={() => hacer(() => activar(empresaId, grupoId, id, !activa))}>{t(activa ? 'cuentas.desactivar' : 'cuentas.activar')}</Boton><Boton tono="peligro" disabled={pendiente} onClick={() => hacer(() => borrar(empresaId, id))}>{t('etiquetas.borrar')}</Boton></div></div>}</ConNombre>
)
