import { Titulo } from '@/componentes/pagina'
import { Panel } from '@/componentes/ui'
import { exigirUsuario } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { CambiarClave, DosPasos, Nombre } from './controles'

export const metadata = { title: t('cuenta.titulo') }

export default async function Cuenta() {
  const u = await exigirUsuario()
  return (
    <div className="entrada mx-auto flex max-w-3xl flex-col gap-5">
      <Titulo titulo={t('cuenta.titulo')} texto={u.email} ayuda={t('cuenta.ayuda')} />
      <Panel><Nombre nombre={u.name} /></Panel>
      <Panel><DosPasos activa={!!u.twoFactorEnabled} /></Panel>
      <Panel><CambiarClave /></Panel>
    </div>
  )
}
