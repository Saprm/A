import type { ReactNode } from 'react'
import { ConEtiquetas } from '@/componentes/etiquetas'
import { listarGrupos } from '@/modulos/etiquetas/servicio'
import { exigirEmpresa } from '@/modulos/sesion/servicio'
import { Marco } from '../../marco'
import { RecordarEmpresa } from './recordar'

export default async function Diseno({ children, params }: { children: ReactNode; params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { contexto } = await exigirEmpresa(empresaId)
  return <Marco empresaId={empresaId}><RecordarEmpresa id={empresaId} /><ConEtiquetas grupos={await listarGrupos(contexto)}>{children}</ConEtiquetas></Marco>
}
