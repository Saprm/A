import { z } from 'zod'
import { anotarLectura } from '@/modulos/escaner/servicio'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { desdeElPrograma } from '@/modulos/sesion/rutas'
import { exigirGastos, exigirId } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

const esquema = z.object({ modo: z.enum(['texto', 'imagen']), lineas: z.array(z.object({ texto: z.string().transform((x) => x.slice(0, 300)), confianza: z.number() })).transform((x) => x.slice(0, 800)) })

/** Lo que ha leído el navegador. */
export async function POST(r: Request, { params }: { params: Promise<{ empresaId: string; gastoId: string }> }) {
  const { empresaId, gastoId } = await params
  const { contexto } = await exigirGastos(empresaId, 'cambiar')
  return desdeElPrograma(r, async () => {
    const v = Number(r.headers.get('content-length')) <= 1_000_000 ? esquema.safeParse(await r.json().catch(() => null)) : null
    if (!v?.success) throw new NoSePuede(t('comun.errorInesperado'))
    await anotarLectura(contexto, exigirId(gastoId), v.data.modo, v.data.lineas)
  })
}
