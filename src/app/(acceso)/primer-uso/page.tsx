import { redirect } from 'next/navigation'
import { entorno } from '@/config/entorno'
import { invitacionValida } from '@/modulos/sesion/invitacion'
import { hayUsuarios } from '@/modulos/usuarios/servicio'
import { t } from '@/textos'
import { FormularioPropietario } from './formulario'

export const metadata = { title: t('primerUso.titulo') }
export const dynamic = 'force-dynamic'

export default async function PrimerUso({ searchParams }: { searchParams: Promise<{ codigo?: string }> }) {
  if (await hayUsuarios()) redirect('/entrar')
  const invitacion = String((await searchParams).codigo ?? '')
  const invitada = invitacionValida(invitacion)
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">{t('primerUso.titulo')}</h1>
      <p className="mt-2 mb-6 text-suave">{t(!invitada ? 'demostracion.sinInvitacion' : entorno.demostracion ? 'demostracion.primerUso' : 'primerUso.texto')}</p>
      {invitada && <FormularioPropietario invitacion={invitacion} />}
    </>
  )
}
