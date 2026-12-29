import { redirect } from 'next/navigation'
import { sesionActual } from '@/modulos/sesion/servicio'
import { hayUsuarios } from '@/modulos/usuarios/servicio'
import { t } from '@/textos'
import { Entrada } from './entrada'

export const metadata = { title: t('entrar.titulo') }

export default async function Entrar() {
  if (await sesionActual()) redirect('/')
  if (!(await hayUsuarios())) redirect('/primer-uso')
  return <Entrada />
}
