import { exigirArea, exigirId } from '@/modulos/sesion/servicio'
import { obtenerPrevio } from '@/modulos/previos/servicio'
import { dibujarPrevio } from '@/modulos/ventas/pdf'

export async function GET(peticion: Request, { params }: { params: Promise<{ empresaId: string; documentoId: string }> }) {
  const { empresaId, documentoId } = await params
  const { contexto } = await exigirArea(empresaId, 'ventas')
  const d = await obtenerPrevio(contexto, exigirId(documentoId))
  if (!d || d.eliminadoEn) return new Response(null, { status: 404 })
  const borrador = d.estado === 'borrador'
  return new Response(new Uint8Array(await dibujarPrevio(d, new URL(peticion.url).searchParams.get('precios') === 'no')), {
    headers: { 'Content-Type': 'application/pdf', 'Cache-Control': 'private, no-store', 'Content-Disposition': `${borrador ? 'inline' : 'attachment'}; filename="${borrador ? 'borrador' : d.codigo}.pdf"` },
  })
}
