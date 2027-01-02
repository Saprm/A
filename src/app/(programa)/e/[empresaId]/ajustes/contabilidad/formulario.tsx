'use client'
import { Formulario } from '@/componentes/formulario'
import { Confirmar } from '@/componentes/confirmar'
import { Boton, Campo } from '@/componentes/ui'
import { t } from '@/textos'
import { guardarPlan, simplificar } from './acciones'

export function FormularioPlan({ empresaId, inicial }: { empresaId: string; inicial: Record<string, string> }) {
  return (
    <Formulario accion={guardarPlan.bind(null, empresaId)} boton={t('comun.guardar')}>{(r) => {
      const v = r.valores ?? inicial
      return <div className="grid gap-4 sm:grid-cols-2">
        <Campo nombre="plan" etiqueta={t('ajustesContabilidad.plan')} ayuda={t('ajustesContabilidad.planAyuda')} defaultValue={v.plan}>{(['pymes', 'normal'] as const).map((x) => <option key={x} value={x}>{t(`cuentas.${x}`)}</option>)}</Campo>
        <Campo nombre="longitudCuenta" etiqueta={t('ajustesContabilidad.longitud')} ayuda={t('ajustesContabilidad.longitudAyuda')} defaultValue={v.longitudCuenta}>{[6, 7, 8, 9, 10, 11, 12].map((x) => <option key={x} value={x}>{x}</option>)}</Campo>
      </div>
    }}</Formulario>
  )
}

export const PasarASimplificada = ({ empresaId }: { empresaId: string }) => <Confirmar tranquilo boton={t('modo.pasarSimplificada')} titulo={t('modo.pasarSimplificadaTitulo')} texto={t('modo.pasarSimplificadaTexto')} confirmar={t('modo.pasarSimplificada')} accion={() => simplificar(empresaId)} disparador={<Boton>{t('modo.pasarSimplificada')}</Boton>} />
