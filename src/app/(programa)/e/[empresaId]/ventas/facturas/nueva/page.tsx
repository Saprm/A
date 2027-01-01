import { Titulo } from '@/componentes/pagina'
import { obtenerContacto } from '@/modulos/contactos/servicio'
import { hoy } from '@/modulos/dinero/fechas'
import { puedeTodo } from '@/modulos/permisos/calculo'
import { exigirArea, exigirId } from '@/modulos/sesion/servicio'
import { duplicarFactura } from '@/modulos/ventas/servicio'
import { t } from '@/textos'
import type { EntradaEditor } from '../editor'
import { EditorNuevo } from '../editor-nuevo'
import { aEditar, paraEditor, preparar } from '../preparar'

export const metadata = { title: t('ventas.nueva') }

export default async function NuevaFactura({ params, searchParams }: { params: Promise<{ empresaId: string }>; searchParams: Promise<{ de?: string; contacto?: string; tipo?: string }> }) {
  const { empresaId } = await params
  const { de, contacto, tipo } = await searchParams
  const { contexto, rol } = await exigirArea(empresaId, 'ventas', 'cambiar')
  const copia = de ? await duplicarFactura(contexto, exigirId(de)) : null
  const clase = copia?.clase ?? (tipo === 'tique' ? 'simplificada' : 'factura')
  const { series, impuestos } = await preparar(contexto, clase)
  const contactoId = copia?.contactoId ?? (contacto ? exigirId(contacto) : null)
  const k = contactoId ? await obtenerContacto(contexto, contactoId) : null
  const cliente = k && !k.eliminadoEn ? k : null
  const serieId = series.find((s) => s.id === copia?.serieId)?.id ?? series[0]!.id
  const inicial: EntradaEditor = copia
    ? { ...aEditar(copia), serieId, contactoId: cliente?.id ?? null }
    : { contactoId: cliente?.id ?? null, serieId, fecha: hoy(), fechaOperacion: null, descuento: '', preciosConIva: clase === 'simplificada', retencion: cliente?.retencion ?? null, formaPago: cliente?.formaPago ?? (clase === 'simplificada' ? 'tarjeta' : 'transferencia'), plazos: [{ dias: cliente?.diasVencimiento ?? 0, pct: '100' }], notas: '', lineas: [] }
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={t(clase === 'simplificada' ? 'ventas.nuevoTique' : 'ventas.nueva')} texto={t('ventas.borradorTexto')} ayuda={t('ventas.ayuda')} />
      <EditorNuevo origen={[clase, de, contacto].join()} ruta={`/e/${empresaId}/ventas/facturas/nueva`} clase={clase} empresaId={empresaId} inicial={inicial} cliente={cliente && paraEditor(cliente)} series={series} impuestos={impuestos} administra={puedeTodo(rol, 'ajustes')} />
    </div>
  )
}
