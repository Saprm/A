import type { ReactNode } from 'react'
import { Abriendo } from '@/componentes/abriendo'
import { Pestanas } from '@/componentes/pestanas'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

export default async function Contabilidad({ children, params }: { children: ReactNode; params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  await exigirArea(empresaId, 'contabilidad')
  const base = `/e/${empresaId}/contabilidad`
  return <div className="flex flex-col gap-5"><Pestanas nombre={t('contabilidad.secciones')} secciones={[[`${base}/resumen`, t('contabilidad.resumen')], [`${base}/asientos`, t('contabilidad.diario')], [`${base}/mayor`, t('contabilidad.mayor')], [`${base}/balances`, t('contabilidad.balances')], [`${base}/plan`, t('contabilidad.plan')]]} /><Abriendo dentro>{children}</Abriendo></div>
}
