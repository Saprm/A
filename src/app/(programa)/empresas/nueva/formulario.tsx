'use client'
import { CamposEmpresa } from '@/componentes/campos-empresa'
import { Formulario } from '@/componentes/formulario'
import { Campo } from '@/componentes/ui'
import { t } from '@/textos'
import { crear } from '../acciones'

export function FormularioNueva() {
  return <Formulario accion={crear} boton={t('empresa.crear')} enviando={t('empresa.creando')} borrador="empresa-nueva">{(r) => <>
    <CamposEmpresa r={r} />
    <Campo nombre="plan" etiqueta={t('ajustesContabilidad.plan')} ayuda={t('ajustesContabilidad.planAyuda')} defaultValue={r.valores?.plan ?? 'pymes'}>{(['pymes', 'normal'] as const).map((x) => <option key={x} value={x}>{t(`cuentas.${x}`)}</option>)}</Campo>
  </>}</Formulario>
}
