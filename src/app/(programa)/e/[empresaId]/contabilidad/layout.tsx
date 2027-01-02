import type { ReactNode } from 'react'
import { Abriendo } from '@/componentes/abriendo'
import { Pestanas } from '@/componentes/pestanas'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

export default async function Contabilidad({ children, params }: { children: ReactNode; params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { empresa } = await exigirArea(empresaId, 'contabilidad'), base = `/e/${empresaId}/contabilidad`, seccion = (ruta: string, clave: Parameters<typeof t>[0]): [string, string] => [`${base}/${ruta}`, t(clave)]
  const comunes = [seccion('activos', 'contabilidad.activos'), seccion('prestamos', 'contabilidad.prestamos'), seccion('etiquetas', 'contabilidad.etiquetas')]
  const secciones = empresa.modo === 'simplificada' ? [seccion('resumen', 'contabilidad.resumen'), seccion('libros', 'contabilidad.libros'), ...comunes]
    : [seccion('resumen', 'contabilidad.resumen'), seccion('asientos', 'contabilidad.diario'), seccion('mayor', 'contabilidad.mayor'), seccion('balances', 'contabilidad.balances'), seccion('libros', 'contabilidad.libros'), ...comunes, seccion('cierre', 'contabilidad.cierre'), seccion('plan', 'contabilidad.plan')]
  return <div className="flex flex-col gap-5"><Pestanas nombre={t('contabilidad.secciones')} secciones={secciones} /><Abriendo dentro>{children}</Abriendo></div>
}
