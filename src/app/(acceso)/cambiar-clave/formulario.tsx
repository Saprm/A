'use client'
import { Formulario } from '@/componentes/formulario'
import { Campo } from '@/componentes/ui'
import { cambiarClave } from '@/modulos/sesion/clave'
import { t } from '@/textos'

export function FormularioClaveInicial() {
  return (
    <Formulario accion={cambiarClave} boton={t('cambiarClave.boton')}>
      {({ errores: e = {} }) => (
        <>
          <Campo nombre="actual" etiqueta={t('cambiarClave.actual')} type="password" autoComplete="current-password" error={e.actual} required />
          <Campo nombre="clave" etiqueta={t('cambiarClave.nueva')} ayuda={t('primerUso.claveAyuda')} type="password" autoComplete="new-password" error={e.clave} required />
          <Campo nombre="repetir" etiqueta={t('cambiarClave.repetir')} type="password" autoComplete="new-password" error={e.repetir} required />
        </>
      )}
    </Formulario>
  )
}
