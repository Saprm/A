import { Titulo } from '@/componentes/pagina'
import { Panel } from '@/componentes/ui'
import { listarCampos } from '@/modulos/contactos/ficha'
import { exigirAjustes } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { NuevoCampo, QuitarCampo } from './controles'

export const metadata = { title: t('camposPropios.titulo') }

export default async function AjustesContactos({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { contexto } = await exigirAjustes(empresaId)
  const campos = await listarCampos(contexto)
  return (
    <>
      <Titulo titulo={t('camposPropios.titulo')} texto={t('camposPropios.texto')} ayuda={t('camposPropios.ayuda')} />
      <Panel>
        {campos.length ? <ul className="mb-4 divide-y divide-linea">{campos.map((x) => <li key={x.id} className="flex flex-wrap items-center gap-3 py-2.5"><span className="min-w-0 flex-1"><span className="font-semibold">{x.nombre}</span><span className="block text-sm text-suave">{t(`tiposCampo.${x.tipo}`)}</span></span><QuitarCampo empresaId={empresaId} id={x.id} nombre={x.nombre} /></li>)}</ul> : <p className="mb-4 text-suave">{t('camposPropios.vacio')}</p>}
        <NuevoCampo empresaId={empresaId} />
      </Panel>
    </>
  )
}
