import type { ReactNode } from 'react'
import { Abriendo } from '@/componentes/abriendo'
import { Pestanas } from '@/componentes/pestanas'
import { puedeVer } from '@/modulos/permisos/calculo'
import { exigirGastos } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

export default async function Compras({ children, params }: { children: ReactNode; params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { rol } = await exigirGastos(empresaId)
  const base = `/e/${empresaId}/compras`
  return <div className="flex flex-col gap-5"><Pestanas nombre={t('menu.compras')} secciones={[[`${base}/gastos`, t('compras.gastos')], [`${base}/escaner`, t('escaner.titulo')], ...(puedeVer(rol, 'gastos') ? [[`${base}/recurrentes`, t('recurrentes.titulo')], [`${base}/tarjetas`, t('tarjetas.titulo')]] as [string, string][] : []), [`${base}/devolver`, t('devolver.titulo')]]} /><Abriendo dentro>{children}</Abriendo></div>
}
