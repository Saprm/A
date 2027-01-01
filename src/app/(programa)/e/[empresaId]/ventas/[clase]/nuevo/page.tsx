import { notFound } from 'next/navigation'
import { Titulo } from '@/componentes/pagina'
import { obtenerContacto } from '@/modulos/contactos/servicio'
import { hoy, sumarDias } from '@/modulos/dinero/fechas'
import { puedeTodo } from '@/modulos/permisos/calculo'
import { duplicarPrevio } from '@/modulos/previos/servicio'
import { claseDeRuta } from '@/modulos/previos/tipos'
import { exigirArea, exigirId } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import type { EntradaEditor } from '../../facturas/editor'
import { EditorNuevo } from '../../facturas/editor-nuevo'
import { aEditar, paraEditor, preparar } from '../../facturas/preparar'

type Props = { params: Promise<{ empresaId: string; clase: string }>; searchParams: Promise<{ de?: string; contacto?: string }> }

export async function generateMetadata({ params }: Props) {
  const clase = claseDeRuta((await params).clase)
  return { title: clase && t(`nuevoPrevio.${clase}`) }
}

export default async function NuevoPrevio({ params, searchParams }: Props) {
  const { empresaId, clase: tramo } = await params
  const clase = claseDeRuta(tramo)
  if (!clase) notFound()
  const { de, contacto } = await searchParams
  const { contexto, rol } = await exigirArea(empresaId, 'ventas', 'cambiar')
  const copia = de ? await duplicarPrevio(contexto, exigirId(de)) : null
  if (copia && copia.clase !== clase) notFound()
  const { series, impuestos } = await preparar(contexto, clase)
  const contactoId = copia?.contactoId ?? (contacto ? exigirId(contacto) : null)
  const k = contactoId ? await obtenerContacto(contexto, contactoId) : null
  const cliente = k && !k.eliminadoEn ? k : null
  const propio = { contactoId: cliente?.id ?? null, serieId: series.find((s) => s.id === copia?.serieId)?.id ?? series[0]!.id, fechaOperacion: null, fechaLimite: clase === 'presupuesto' ? sumarDias(hoy(), 30) : null, cadaMeses: copia?.cadaMeses ?? (clase === 'contrato' ? 1 : null), avisoDias: copia?.avisoDias ?? 30, direccionId: copia?.direccionId ?? null }
  const inicial: EntradaEditor = copia
    ? { ...aEditar({ ...copia, fechaOperacion: null, lineas: copia.lineas.map((l) => ({ ...l, origenId: null })) }), ...propio }
    : { ...propio, fecha: hoy(), descuento: '', preciosConIva: false, retencion: cliente?.retencion ?? null, formaPago: cliente?.formaPago ?? 'transferencia', plazos: [{ dias: cliente?.diasVencimiento ?? 0, pct: '100' }], notas: '', lineas: [] }
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={t(`nuevoPrevio.${clase}`)} texto={t('previos.borradorTexto')} ayuda={t(`ayudaPrevio.${clase}`)} />
      <EditorNuevo origen={[clase, de, contacto].join()} ruta={`/e/${empresaId}/ventas/${tramo}/nuevo`} clase={clase} empresaId={empresaId} inicial={inicial} cliente={cliente && paraEditor(cliente)} series={series} impuestos={impuestos} administra={puedeTodo(rol, 'ajustes')} />
    </div>
  )
}
