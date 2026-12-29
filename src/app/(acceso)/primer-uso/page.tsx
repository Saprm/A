import { redirect } from 'next/navigation'
import { hayUsuarios } from '@/modulos/usuarios/servicio'
import { t } from '@/textos'
import { FormularioPropietario } from './formulario'

export const metadata = { title: t('primerUso.titulo') }
export const dynamic = 'force-dynamic'

export default async function PrimerUso() {
  if (await hayUsuarios()) redirect('/entrar')
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">{t('primerUso.titulo')}</h1>
      <p className="mt-2 mb-6 text-suave">{t('primerUso.texto')}</p>
      <FormularioPropietario />
    </>
  )
}
