import { abrirAdjunto } from '@/modulos/contactos/ficha'
import { exigirArea, exigirId } from '@/modulos/sesion/servicio'

/** Siempre como descarga: un archivo ajeno no se abre nunca dentro del programa. */
export async function GET(_: Request, { params }: { params: Promise<{ empresaId: string; contactoId: string; archivoId: string }> }) {
  const { empresaId, contactoId, archivoId } = await params
  const { contexto } = await exigirArea(empresaId, 'ventas')
  const a = await abrirAdjunto(contexto, exigirId(contactoId), exigirId(archivoId))
  if (!a) return new Response(null, { status: 404 })
  return new Response(new Uint8Array(a.contenido), { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'private, no-store', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(a.nombre).replace(/['()*]/g, (l) => `%${l.charCodeAt(0).toString(16).toUpperCase()}`)}` } })
}
