import type { ReactNode } from 'react'
import { Abriendo } from '@/componentes/abriendo'
import { Pestanas } from '@/componentes/pestanas'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

export default async function Diseno({ children, params }: { children: ReactNode; params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  await exigirArea(empresaId, 'productos')
  const base = `/e/${empresaId}/productos`
  return <div className="flex flex-col gap-5"><Pestanas nombre={t('productos.titulo')} secciones={[[base, t('tarifas.catalogo')], [`${base}/tarifas`, t('tarifas.titulo')]]} /><Abriendo dentro>{children}</Abriendo></div>
}
