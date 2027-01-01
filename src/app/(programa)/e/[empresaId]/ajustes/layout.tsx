import type { ReactNode } from 'react'
import { Abriendo } from '@/componentes/abriendo'
import { entorno } from '@/config/entorno'
import { exigirAjustes } from '@/modulos/sesion/servicio'
import { Secciones } from './secciones'

export default async function Ajustes({ children, params }: { children: ReactNode; params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { usuario } = await exigirAjustes(empresaId)
  return <div className="flex flex-col gap-5"><Secciones empresaId={empresaId} copias={!!usuario.esPropietario && !entorno.demostracion} /><Abriendo dentro>{children}</Abriendo></div>
}
