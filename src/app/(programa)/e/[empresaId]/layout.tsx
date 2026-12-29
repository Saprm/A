import type { ReactNode } from 'react'
import { Marco } from '../../marco'
import { RecordarEmpresa } from './recordar'

export default async function Diseno({ children, params }: { children: ReactNode; params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  return <Marco empresaId={empresaId}><RecordarEmpresa id={empresaId} />{children}</Marco>
}
