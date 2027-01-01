import type { ReactNode } from 'react'
import { Abriendo } from '@/componentes/abriendo'
import { Pestanas } from '@/componentes/pestanas'
import { CLASES_PREVIO, RUTA_PREVIO } from '@/modulos/previos/tipos'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

export default async function Ventas({ children, params }: { children: ReactNode; params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  await exigirArea(empresaId, 'ventas')
  const base = `/e/${empresaId}/ventas`
  return <div className="flex flex-col gap-5"><Pestanas nombre={t('previos.secciones')} secciones={[[`${base}/facturas`, t('ventas.titulo')], ...CLASES_PREVIO.map((c): [string, string] => [`${base}/${RUTA_PREVIO[c]}`, t(`clasesSerie.${c}`)])]} /><Abriendo dentro>{children}</Abriendo></div>
}
