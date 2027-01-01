import { NoSePuede, SinPermiso } from '@/modulos/permisos/calculo'

/** Direcciones que cambian datos sin ser acciones de una pantalla. Solo las puede llamar el propio programa: desde otra web, el navegador no deja mandar la cabecera. */
export async function desdeElPrograma(r: Request, hacer: () => Promise<unknown>): Promise<Response> {
  if (r.headers.get('x-cuadra') !== '1') return new Response(null, { status: 403 })
  try {
    return Response.json(await hacer() ?? {})
  } catch (e) {
    if (e instanceof NoSePuede || e instanceof SinPermiso) return Response.json({ mensaje: e.message }, { status: 400 })
    throw e
  }
}
