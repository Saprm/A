'use client'
import { useState } from 'react'
import { CamposEmpresa } from '@/componentes/campos-empresa'
import { Formulario } from '@/componentes/formulario'
import { Campo } from '@/componentes/ui'
import { t } from '@/textos'
import { crear } from '../acciones'

export function FormularioNueva() {
  const [tipo, setTipo] = useState('')
  return (
    <div onChange={(e) => { const x = e.target as unknown as HTMLSelectElement; if (x.name === 'tipo') setTipo(x.value) }}>
      <Formulario accion={crear} boton={t('empresa.crear')} enviando={t('empresa.creando')} borrador="empresa-nueva">{(r) => <>
        <CamposEmpresa r={r} />
        <fieldset><legend className="mb-4 text-lg font-semibold">{t('ajustes.contabilidad')}</legend>
          <div className="grid gap-5 sm:grid-cols-2">
            {(tipo || r.valores?.tipo) === 'autonomo' && <Campo nombre="modo" etiqueta={t('modo.titulo')} ayuda={t('modo.ayuda')} defaultValue={r.valores?.modo ?? 'simplificada'}>{(['simplificada', 'completa'] as const).map((x) => <option key={x} value={x}>{t(`modo.${x}`)}</option>)}</Campo>}
            <Campo nombre="plan" etiqueta={t('ajustesContabilidad.plan')} ayuda={t('ajustesContabilidad.planAyuda')} defaultValue={r.valores?.plan ?? 'pymes'}>{(['pymes', 'normal'] as const).map((x) => <option key={x} value={x}>{t(`cuentas.${x}`)}</option>)}</Campo>
          </div></fieldset>
      </>}</Formulario>
    </div>
  )
}
