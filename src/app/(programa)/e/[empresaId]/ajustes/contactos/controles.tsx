'use client'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Confirmar } from '@/componentes/confirmar'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario } from '@/componentes/formulario'
import { Aviso, Boton, Campo } from '@/componentes/ui'
import { TIPOS_CAMPO } from '@/modulos/contactos/tipos'
import { t } from '@/textos'
import { crear, quitar } from './acciones'

export function NuevoCampo({ empresaId }: { empresaId: string }) {
  const [abierto, setAbierto] = useState(false)
  const [hecho, setHecho] = useState('')
  return (
    <>
      <Dialogo titulo={t('camposPropios.nuevo')} abierto={abierto} alCambiar={(a) => { setAbierto(a); setHecho('') }} disparador={<Boton><Plus size={16} aria-hidden />{t('camposPropios.nuevo')}</Boton>}>
        <Formulario accion={crear.bind(null, empresaId)} boton={t('camposPropios.crear')} alTerminar={(r) => { setAbierto(false); setHecho(r.mensaje ?? '') }}>{(r) => <>
          <Campo nombre="nombre" etiqueta={t('camposPropios.nombre')} defaultValue={r.valores?.nombre} error={r.errores?.nombre} autoComplete="off" required />
          <Campo nombre="tipo" etiqueta={t('camposPropios.tipo')} defaultValue={r.valores?.tipo ?? 'texto'}>{TIPOS_CAMPO.map((x) => <option key={x} value={x}>{t(`tiposCampo.${x}`)}</option>)}</Campo>
        </>}</Formulario>
      </Dialogo>
      {hecho && <Aviso tono="correcto" className="mt-3">{hecho}</Aviso>}
    </>
  )
}
export function QuitarCampo({ empresaId, id, nombre }: { empresaId: string; id: string; nombre: string }) {
  return <Confirmar boton={t('ficha.quitar')} etiqueta={t('ficha.quitarDe', { nombre })} titulo={t('camposPropios.quitarTitulo', { nombre })} texto={t('camposPropios.quitarTexto')} confirmar={t('ficha.quitar')} accion={() => quitar(empresaId, id)} />
}
