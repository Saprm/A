import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { listarEmpresas } from '@/modulos/empresas/servicio'
import { contextoUsuario, sesionActual } from '@/modulos/sesion/servicio'
import { hayUsuarios } from '@/modulos/usuarios/servicio'

/** Lleva a cada persona donde le toca. */
export default async function Portada() {
  if (!(await sesionActual())) redirect((await hayUsuarios()) ? '/entrar' : '/primer-uso')
  const empresas = await listarEmpresas(await contextoUsuario())
  if (!empresas.length) redirect('/empresas')
  const ultima = (await cookies()).get('ultima_empresa')?.value
  redirect(`/e/${(empresas.find((e) => e.id === ultima) ?? empresas[0]!).id}/inicio`)
}
