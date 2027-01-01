import Link from '@/componentes/enlace'
import { redirect } from 'next/navigation'
import { DosPasos } from '@/app/(programa)/cuenta/controles'
import { estiloBoton } from '@/componentes/ui'
import { entorno } from '@/config/entorno'
import { sesionActual } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

export const metadata = { title: t('demostracion.dosPasosTitulo') }

export default async function ActivarDosPasos() {
  const s = await sesionActual()
  if (!s) redirect('/entrar')
  if (s.user.debeCambiarClave) redirect('/cambiar-clave')
  if (!entorno.demostracion) redirect('/')
  const activa = !!s.user.twoFactorEnabled
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">{t('demostracion.dosPasosTitulo')}</h1>
      <p className="mt-2 mb-6 text-suave">{t('demostracion.dosPasosTexto')}</p>
      {activa ? <Link href="/" className={estiloBoton({ tono: 'principal' })}>{t('demostracion.continuar')}</Link> : <DosPasos activa={false} />}
    </>
  )
}
