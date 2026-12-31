'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import type { Accion, Resultado } from '@/componentes/formulario'
import { NoSePuede, SinPermiso } from '@/modulos/permisos/calculo'
import { esquemaPrevio, esquemaRenovar, type EntradaPrevio } from '@/modulos/previos/esquema'
import { cambiarEstado, convertir, generarCuotas, guardarPrevio, obtenerPrevio, papeleraPrevio, renovarContrato, terminarPrevio } from '@/modulos/previos/servicio'
import { CLASES_PREVIO, ESTADOS_PREVIO, RUTA_PREVIO, type ClasePrevio, type Destino, type EstadoPrevio } from '@/modulos/previos/tipos'
import { procesar } from '@/modulos/sesion/acciones'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import type { Guardado } from '../facturas/acciones'

const seguir = async (empresaId: string) => (await exigirArea(empresaId, 'ventas', 'cambiar')).contexto
const decir = (e: unknown): string => {
  if (e instanceof NoSePuede || e instanceof SinPermiso) return e.message
  throw e
}
const ruta = (empresaId: string, clase: ClasePrevio | 'factura', id = '') => `/e/${empresaId}/ventas/${clase === 'factura' ? 'facturas' : RUTA_PREVIO[clase]}${id && `/${id}`}`

/** Guarda mientras se escribe, como en las facturas. */
export async function guardarDocumento(empresaId: string, id: string | null, datos: EntradaPrevio): Promise<Guardado> {
  const c = await seguir(empresaId)
  const v = esquemaPrevio.safeParse(datos)
  if (!v.success) return { id, faltas: [], errores: Object.fromEntries(v.error.issues.map((i) => [i.path.join('.'), i.message])) }
  try {
    const nuevo = await guardarPrevio(c, id, v.data)
    return { id: nuevo, errores: {}, faltas: (await obtenerPrevio(c, nuevo))!.faltas.map((cual) => ({ cual, texto: t(`faltas.${cual}`) })) }
  } catch (e) {
    return { id, faltas: [], errores: {}, mensaje: decir(e) }
  }
}

export async function terminar(empresaId: string, id: string): Promise<Resultado> {
  const c = await seguir(empresaId)
  try {
    await terminarPrevio(c, id)
    await generarCuotas(c)
  } catch (e) {
    return { mensaje: decir(e) }
  }
  revalidatePath('/', 'layout')
  redirect(`${ruta(empresaId, (await obtenerPrevio(c, id))!.clase, id)}?listo=si`)
}

export async function mandarPapelera(empresaId: string, id: string, dentro: boolean): Promise<Resultado> {
  const c = await seguir(empresaId)
  let clase
  try {
    clase = await papeleraPrevio(c, id, dentro)
  } catch (e) {
    return { mensaje: decir(e) }
  }
  revalidatePath('/', 'layout')
  redirect(ruta(empresaId, clase, dentro ? '' : id))
}

export async function ponerEstado(empresaId: string, id: string, estado: EstadoPrevio): Promise<Resultado> {
  const c = await seguir(empresaId)
  if (!ESTADOS_PREVIO.includes(estado)) return { mensaje: t('previos.pasoImposible') }
  try {
    await cambiarEstado(c, id, estado)
    if (estado === 'activo') await generarCuotas(c)
  } catch (e) {
    return { mensaje: decir(e) }
  }
  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function renovar(empresaId: string, id: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const c = await seguir(empresaId)
  const r = await procesar(esquemaRenovar, datos, async (v) => { await renovarContrato(c, id, v); await generarCuotas(c); return { ok: true, mensaje: t('contratos.renovado') } })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}

/** Prepara el documento siguiente en borrador y lo abre. */
export async function pasarA(empresaId: string, ids: string[], destino: Destino): Promise<Resultado> {
  const c = await seguir(empresaId)
  if (!z.array(z.uuid()).max(100).safeParse(ids).success || (destino !== 'factura' && !CLASES_PREVIO.includes(destino))) return { mensaje: t('previos.pasoImposible') }
  let r
  try {
    r = await convertir(c, ids, destino)
  } catch (e) {
    return { mensaje: decir(e) }
  }
  revalidatePath('/', 'layout')
  redirect(ruta(empresaId, r.clase, r.id))
}
