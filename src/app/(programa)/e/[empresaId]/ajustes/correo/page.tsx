import { Titulo } from '@/componentes/pagina'
import { Aviso, Panel } from '@/componentes/ui'
import { entorno } from '@/config/entorno'
import { obtenerCorreo } from '@/modulos/correo/servicio'
import { GMAIL } from '@/modulos/correo/tipos'
import { exigirAjustes } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { FormularioCorreo, OpcionesCorreo } from './controles'

export const metadata = { title: t('correo.titulo') }

export default async function AjustesCorreo({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { empresa: e, contexto } = await exigirAjustes(empresaId)
  const x = entorno.demostracion ? null : await obtenerCorreo(contexto)
  return (
    <>
      <Titulo titulo={t('correo.titulo')} texto={t('correo.texto')} ayuda={t('correo.ayuda')} />
      {entorno.demostracion ? <Aviso tono="aviso">{t('correo.demostracion')}</Aviso> : <>
        <Panel><FormularioCorreo empresaId={empresaId} hay={!!x} inicial={x
          ? { proveedor: x.servidor === GMAIL.servidor ? 'gmail' : 'otro', direccion: x.direccion, nombre: x.nombre, servidor: x.servidor === GMAIL.servidor ? '' : x.servidor, puerto: String(x.puerto), usuario: x.usuario === x.direccion ? '' : x.usuario }
          : { proveedor: 'gmail', direccion: e.email ?? '', nombre: e.nombreComercial ?? e.razonSocial, servidor: '', puerto: '465', usuario: '' }} /></Panel>
        {x && <OpcionesCorreo empresaId={empresaId} />}
        <p className="text-sm text-suave">{t('correo.seguridad')}</p>
      </>}
    </>
  )
}
