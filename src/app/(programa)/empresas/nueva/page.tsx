import { Panel, estiloTitulo } from '@/componentes/ui'
import { t } from '@/textos'
import { FormularioNueva } from './formulario'

export const metadata = { title: t('empresa.nueva') }

export default function NuevaEmpresa() {
  return (
    <div className="entrada mx-auto flex max-w-3xl flex-col gap-6">
      <div><h1 className={estiloTitulo}>{t('empresa.nueva')}</h1><p className="mt-1.5 text-suave">{t('empresa.nuevaTexto')}</p></div>
      <Panel><FormularioNueva /></Panel>
    </div>
  )
}
