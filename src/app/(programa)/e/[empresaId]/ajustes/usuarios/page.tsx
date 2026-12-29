import { Titulo } from '@/componentes/pagina'
import { Panel, Pildora } from '@/componentes/ui'
import { exigirAjustes } from '@/modulos/sesion/servicio'
import { listarMiembros } from '@/modulos/usuarios/servicio'
import { t } from '@/textos'
import { Anadir, CambiarRol, Quitar } from './controles'

export const metadata = { title: t('ajustes.usuarios') }

export default async function Usuarios({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { contexto, usuario } = await exigirAjustes(empresaId)
  const personas = await listarMiembros(contexto)
  return (
    <>
      <Titulo titulo={t('ajustes.usuarios')} texto={t('usuarios.texto')} ayuda={t('usuarios.ayuda')}><Anadir empresaId={empresaId} /></Titulo>
      <Panel>
        <ul className="divide-y divide-linea">
          {personas.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 py-4 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1 basis-56">
                <p className="font-semibold break-words">{p.nombre}{p.id === usuario.id && <span className="font-normal text-suave"> ({t('usuarios.tu')})</span>}</p>
                <p className="break-words text-suave">{p.email}</p>
              </div>
              <span className="flex items-center gap-2 text-sm text-suave">{t('usuarios.dosPasos')}<Pildora tono={p.dosPasos ? 'correcto' : 'aviso'}>{t(p.dosPasos ? 'usuarios.activado' : 'usuarios.sinActivar')}</Pildora></span>
              <CambiarRol empresaId={empresaId} id={p.id} nombre={p.nombre} rol={p.rol} />
              <Quitar empresaId={empresaId} id={p.id} nombre={p.nombre} />
            </li>
          ))}
        </ul>
      </Panel>
    </>
  )
}
