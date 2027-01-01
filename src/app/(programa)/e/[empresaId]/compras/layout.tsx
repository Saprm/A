import type { ReactNode } from 'react'
import { Abriendo } from '@/componentes/abriendo'
import { Pestanas } from '@/componentes/pestanas'
import { exigirGastos } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

export default async function Compras({ children, params }: { children: ReactNode; params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  await exigirGastos(empresaId)
  const base = `/e/${empresaId}/compras`
  return <div className="flex flex-col gap-5"><Pestanas nombre={t('menu.compras')} secciones={[[`${base}/gastos`, t('compras.gastos')], [`${base}/escaner`, t('escaner.titulo')]]} /><Abriendo dentro>{children}</Abriendo></div>
}
