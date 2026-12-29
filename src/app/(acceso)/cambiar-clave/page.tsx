import { redirect } from 'next/navigation'
import { sesionActual } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { FormularioClaveInicial } from './formulario'

export const metadata = { title: t('cambiarClave.titulo') }

export default async function CambiarClave() {
  const s = await sesionActual()
  if (!s) redirect('/entrar')
  if (!s.user.debeCambiarClave) redirect('/')
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">{t('cambiarClave.titulo')}</h1>
      <p className="mt-2 mb-6 text-suave">{t('cambiarClave.texto')}</p>
      <FormularioClaveInicial />
    </>
  )
}
