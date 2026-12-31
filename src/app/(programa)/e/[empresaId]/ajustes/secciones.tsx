import { Pestanas } from '@/componentes/pestanas'
import { t } from '@/textos'

export function Secciones({ empresaId, copias }: { empresaId: string; copias: boolean }) {
  const base = `/e/${empresaId}/ajustes`
  return (
    <Pestanas nombre={t('ajustes.secciones')} secciones={[
      [`${base}/empresa`, t('ajustes.empresa')], [`${base}/facturas`, t('ajustes.facturas')], [`${base}/contabilidad`, t('ajustes.contabilidad')], [`${base}/usuarios`, t('ajustes.usuarios')], [`${base}/historial`, t('ajustes.historial')],
      ...(copias ? [['/copias', t('ajustes.copias')] as [string, string]] : []),
    ]} />
  )
}
