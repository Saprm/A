import { datosCuentas } from '@/modulos/contabilidad/cuentas-anuales'
import { dibujarCuentas } from '@/modulos/contabilidad/pdf'
import { exigirCompleta } from '@/modulos/sesion/servicio'

export async function GET(r: Request, { params }: { params: Promise<{ empresaId: string }> }) {
  const { contexto } = await exigirCompleta((await params).empresaId), anio = Number(new URL(r.url).searchParams.get('anio'))
  if (!Number.isInteger(anio) || anio < 2000 || anio > 2100) return new Response(null, { status: 404 })
  return new Response(new Uint8Array(await dibujarCuentas(await datosCuentas(contexto, anio))), {
    headers: { 'Content-Type': 'application/pdf', 'Cache-Control': 'private, no-store', 'Content-Disposition': `attachment; filename="cuentas-anuales-${anio}.pdf"` },
  })
}
