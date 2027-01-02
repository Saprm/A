'use client'
import { Pencil, Plus } from 'lucide-react'
import { useState, useTransition } from 'react'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario } from '@/componentes/formulario'
import { Aviso, Boton, Campo } from '@/componentes/ui'
import { t } from '@/textos'
import { activar, anadir, renombrar } from './acciones'

export function AnadirCuenta({ empresaId, cifras }: { empresaId: string; cifras: number }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <Dialogo titulo={t('cuentas.anadir')} abierto={abierto} alCambiar={setAbierto} disparador={<Boton tono="principal"><Plus size={16} aria-hidden />{t('cuentas.anadir')}</Boton>}>
      <Formulario accion={anadir.bind(null, empresaId)} boton={t('cuentas.guardar')} alTerminar={() => setAbierto(false)}>
        {(r) => <>
          <Campo nombre="codigo" etiqueta={t('cuentas.codigo')} ayuda={t('cuentas.codigoAyuda', { n: cifras })} inputMode="numeric" autoComplete="off" defaultValue={r.valores?.codigo} error={r.errores?.codigo} />
          <Campo nombre="nombre" etiqueta={t('cuentas.nombre')} autoComplete="off" defaultValue={r.valores?.nombre} error={r.errores?.nombre} />
        </>}
      </Formulario>
    </Dialogo>
  )
}

/** Cambiar el nombre o dejar de ofrecerla. Una cuenta con movimientos no se borra. */
export function CambiarCuenta({ empresaId, codigo, nombre, activa }: { empresaId: string; codigo: string; nombre: string; activa: boolean }) {
  const [abierto, setAbierto] = useState(false), [fallo, setFallo] = useState(''), [pendiente, empezar] = useTransition()
  const alternar = () => empezar(async () => { const r = await activar(empresaId, codigo, !activa).catch(() => ({ mensaje: t('comun.errorInesperado') })); if (r.mensaje) setFallo(r.mensaje); else setAbierto(false) })
  return (
    <Dialogo titulo={t('cuentas.cambiar', { codigo })} abierto={abierto} alCambiar={(a) => { setAbierto(a); setFallo('') }} disparador={<button type="button" aria-label={t('cuentas.cambiar', { codigo })} className="relative z-10 grid size-9 shrink-0 pulsable place-items-center rounded-full text-suave hover:bg-panel hover:text-principal"><Pencil size={14} aria-hidden /></button>}>
      <Formulario accion={renombrar.bind(null, empresaId, codigo)} boton={t('comun.guardar')} alTerminar={() => setAbierto(false)}>{(r) => <Campo id={`nombre-${codigo}`} nombre="nombre" etiqueta={t('cuentas.nombre')} autoComplete="off" defaultValue={r.valores?.nombre ?? nombre} error={r.errores?.nombre} />}</Formulario>
      <div className="mt-5 border-t border-linea pt-4"><p className="mb-3 text-suave">{t(activa ? 'cuentas.desactivarTexto' : 'cuentas.activarTexto')}</p><Boton disabled={pendiente} onClick={alternar}>{t(activa ? 'cuentas.desactivar' : 'cuentas.activar')}</Boton></div>
      {fallo && <Aviso tono="error" className="mt-4">{fallo}</Aviso>}
    </Dialogo>
  )
}
