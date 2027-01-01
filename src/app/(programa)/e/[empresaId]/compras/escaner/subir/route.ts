import { subirDocumento, TOPE } from '@/modulos/escaner/servicio'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { desdeElPrograma } from '@/modulos/sesion/rutas'
import { exigirGastos } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

export async function POST(r: Request, { params }: { params: Promise<{ empresaId: string }> }) {
  const { contexto } = await exigirGastos((await params).empresaId, 'cambiar')
  return desdeElPrograma(r, async () => {
    // Antes de leerlo: lo que no cabe no llega a ocupar memoria
    if (!(Number(r.headers.get('content-length')) <= TOPE + 10_000)) throw new NoSePuede(t('escaner.grande'))
    const f = (await r.formData()).get('archivo')
    if (!(f instanceof File)) throw new NoSePuede(t('escaner.vacio'))
    return subirDocumento(contexto, f.name, Buffer.from(await f.arrayBuffer()))
  })
}
