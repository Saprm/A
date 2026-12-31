import { exigirArea, exigirId } from '@/modulos/sesion/servicio'
import { pdfFactura } from '@/modulos/ventas/pdf'
import { obtenerFactura } from '@/modulos/ventas/servicio'

export async function GET(_: Request, { params }: { params: Promise<{ empresaId: string; facturaId: string }> }) {
  const { empresaId, facturaId } = await params
  const { contexto } = await exigirArea(empresaId, 'ventas')
  const f = await obtenerFactura(contexto, exigirId(facturaId))
  if (!f || f.eliminadoEn) return new Response(null, { status: 404 })
  return new Response(new Uint8Array(await pdfFactura(f)), {
    headers: { 'Content-Type': 'application/pdf', 'Cache-Control': 'private, no-store', 'Content-Disposition': `${f.codigo ? 'attachment' : 'inline'}; filename="${f.codigo ?? 'borrador'}.pdf"` },
  })
}
