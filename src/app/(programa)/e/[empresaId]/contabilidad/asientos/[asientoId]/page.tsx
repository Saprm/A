import { notFound } from 'next/navigation'
import { AsientoTabla } from '@/componentes/asiento'
import { Titulo } from '@/componentes/pagina'
import { cuentasParaElegir } from '@/modulos/contabilidad/manuales'
import { explicaciones, obtenerAsiento } from '@/modulos/contabilidad/servicio'
import { aEuros, paraEditar } from '@/modulos/dinero/calculo'
import { exigirArea, exigirId } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { EditorAsiento } from '../editor'

export const metadata = { title: t('contabilidad.diario') }

/** Uno escrito a mano se cambia aquí. Los demás, y los que ya no se pueden tocar, solo se ven. */
export default async function PaginaAsiento({ params }: { params: Promise<{ empresaId: string; asientoId: string }> }) {
  const { empresaId, asientoId } = await params
  const { contexto, cambia } = await exigirArea(empresaId, 'contabilidad')
  const a = await obtenerAsiento(contexto, exigirId(asientoId))
  if (!a) notFound()
  const titulo = t('contabilidad.asiento', { n: a.numero }), cifra = (x: bigint) => (x ? paraEditar(aEuros(x), 2) : '')
  if (!cambia || a.tipo !== 'manual' || a.anula || a.anulado || a.cerrado) return <><Titulo titulo={titulo} ayuda={t('contabilidad.ayudaDiario')} /><AsientoTabla a={a} empresaId={empresaId} porque={(await explicaciones(contexto, [a])).get(a.id)!} conDocumento cambia={cambia} /></>
  return (
    <>
      <Titulo titulo={t('manuales.cambiando', { n: a.numero })} texto={t('manuales.cambiandoTexto')} ayuda={t('manuales.ayuda')} />
      <EditorAsiento empresaId={empresaId} id={a.id} cuentas={await cuentasParaElegir(contexto)} plantillas={[]} inicial={{ fecha: a.fecha, concepto: a.concepto, apuntes: a.apuntes.map((x) => ({ cuenta: x.cuenta, debe: cifra(x.debe), haber: cifra(x.haber) })) }} />
    </>
  )
}
