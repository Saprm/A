'use client'
import { Formulario } from '@/componentes/formulario'
import { Campo } from '@/componentes/ui'
import { t } from '@/textos'
import { crearPrimerUsuario } from './acciones'

export function FormularioPropietario({ invitacion }: { invitacion: string }) {
  return (
    <Formulario accion={crearPrimerUsuario} boton={t('primerUso.boton')}>
      {({ errores: e = {}, valores: v = {} }) => (
        <>
          <input type="hidden" name="invitacion" value={invitacion} />
          <Campo nombre="nombre" etiqueta={t('primerUso.nombre')} autoComplete="name" defaultValue={v.nombre} error={e.nombre} required />
          <Campo nombre="email" etiqueta={t('primerUso.email')} type="email" autoComplete="username" defaultValue={v.email} error={e.email} required />
          <Campo nombre="clave" etiqueta={t('primerUso.clave')} ayuda={t('primerUso.claveAyuda')} type="password" autoComplete="new-password" error={e.clave} required />
          <Campo nombre="repetir" etiqueta={t('primerUso.repetir')} type="password" autoComplete="new-password" error={e.repetir} required />
        </>
      )}
    </Formulario>
  )
}
