import { Titulo } from '@/componentes/pagina'
import { Panel } from '@/componentes/ui'
import { exigirAjustes } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { BorrarEjemplo, EnviarPapelera, FormularioEmpresa } from './formulario'

export const metadata = { title: t('ajustes.empresa') }

export default async function AjustesEmpresa({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { empresa: e } = await exigirAjustes(empresaId)
  const s = (v: string | null) => v ?? ''
  return (
    <>
      <Titulo titulo={t('ajustes.empresa')} texto={t('ajustesEmpresa.texto')} ayuda={t('ajustesEmpresa.ayuda')} />
      <Panel>
        <FormularioEmpresa id={e.id} inicial={{
          tipo: e.tipo, razonSocial: e.razonSocial, nombreComercial: s(e.nombreComercial), nif: s(e.nif), direccion: s(e.direccion), codigoPostal: s(e.codigoPostal),
          municipio: s(e.municipio), provincia: s(e.provincia), email: s(e.email), telefono: s(e.telefono),
        }} />
      </Panel>
      <Panel className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-1 basis-72"><h2 className="text-lg font-semibold">{t(e.esEjemplo ? 'ejemplo.borrar' : 'ajustesEmpresa.papelera')}</h2><p className="mt-1 text-suave">{t(e.esEjemplo ? 'ejemplo.borrarTexto' : 'ajustesEmpresa.papeleraTexto')}</p></div>
        {e.esEjemplo ? <BorrarEjemplo id={e.id} nombre={e.razonSocial} /> : <EnviarPapelera id={e.id} nombre={e.razonSocial} />}
      </Panel>
    </>
  )
}
