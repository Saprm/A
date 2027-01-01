import type { ReactNode } from 'react'
import { exigirGastos } from '@/modulos/sesion/servicio'

export default async function Compras({ children, params }: { children: ReactNode; params: Promise<{ empresaId: string }> }) {
  await exigirGastos((await params).empresaId)
  return children
}
