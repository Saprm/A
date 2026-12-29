import type { ReactNode } from 'react'
import { exigirAjustes } from '@/modulos/sesion/servicio'
import { Secciones } from './secciones'

export default async function Ajustes({ children, params }: { children: ReactNode; params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { usuario } = await exigirAjustes(empresaId)
  return <div className="flex flex-col gap-6"><Secciones empresaId={empresaId} propietario={!!usuario.esPropietario} />{children}</div>
}
