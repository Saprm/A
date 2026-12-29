import { Readable } from 'node:stream'
import { abrirCopia } from '@/modulos/copias/servicio'
import { exigirPropietario } from '@/modulos/sesion/servicio'

export async function GET(_: Request, { params }: { params: Promise<{ archivo: string }> }) {
  await exigirPropietario()
  const { archivo } = await params
  const copia = await abrirCopia(archivo)
  if (!copia) return new Response(null, { status: 404 })
  return new Response(Readable.toWeb(copia.flujo) as ReadableStream, {
    headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(copia.bytes), 'Content-Disposition': `attachment; filename="${archivo}"` },
  })
}
