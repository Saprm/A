import { exigirArea, exigirId } from '@/modulos/sesion/servicio'
import { obtenerFactura } from '@/modulos/ventas/servicio'
import { admiteUbl, crearUbl } from '@/modulos/ventas/ubl'
import { validarUbl } from '@/modulos/ventas/validar-ubl'

/** Solo entrega el archivo si pasa las reglas oficiales. */
export async function GET(_: Request, { params }: { params: Promise<{ empresaId: string; facturaId: string }> }) {
  const { empresaId, facturaId } = await params
  const { contexto } = await exigirArea(empresaId, 'ventas')
  const f = await obtenerFactura(contexto, exigirId(facturaId))
  if (!f || f.eliminadoEn || !admiteUbl(f)) return new Response(null, { status: 404 })
  const xml = crearUbl(f), fallos = await validarUbl(xml)
  if (fallos.length) {
    console.error(`Factura electrónica ${f.id}:`, fallos)
    return Response.json({ fallos }, { status: 422, headers: { 'Cache-Control': 'private, no-store' } })
  }
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'private, no-store', 'Content-Disposition': `attachment; filename="${f.codigo}.xml"` } })
}
