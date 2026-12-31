import type { ReactNode } from 'react'
import { exigirArea } from '@/modulos/sesion/servicio'

export default async function Diseno({ children, params }: { children: ReactNode; params: Promise<{ empresaId: string }> }) {
  await exigirArea((await params).empresaId, 'productos')
  return children
}
