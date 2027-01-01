import { abrirDocumento } from '@/modulos/escaner/servicio'
import { exigirGastos, exigirId } from '@/modulos/sesion/servicio'

const TIPOS = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', xml: 'application/octet-stream' }

/** La pantalla del gasto lo dibuja. Abierto por su cuenta, siempre se descarga: un archivo ajeno no se abre nunca dentro del programa. */
export async function GET(_: Request, { params }: { params: Promise<{ empresaId: string; gastoId: string }> }) {
  const { empresaId, gastoId } = await params
  const { contexto } = await exigirGastos(empresaId)
  const a = await abrirDocumento(contexto, exigirId(gastoId))
  if (!a) return new Response(null, { status: 404 })
  return new Response(new Uint8Array(a.contenido), { headers: { 'Content-Type': TIPOS[a.tipo], 'Cache-Control': 'private, max-age=600', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(a.nombre).replace(/['()*]/g, (l) => `%${l.charCodeAt(0).toString(16).toUpperCase()}`)}` } })
}
