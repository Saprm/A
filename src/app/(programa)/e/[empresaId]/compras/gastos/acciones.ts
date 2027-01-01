'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { Accion, Resultado } from '@/componentes/formulario'
import { esquemaGasto, type EntradaGasto } from '@/modulos/compras/esquema'
import type { FaltaGasto } from '@/modulos/compras/faltas'
import { anularPago, confirmarGasto, crearProveedor, datosProveedor, guardarGasto, obtenerGasto, papeleraGasto, reabrirGasto, registrarPago, type ProveedorElegido } from '@/modulos/compras/servicio'
import type { MotivoDuplicado } from '@/modulos/compras/tipos'
import { esquemaDesplazamiento, type EntradaDesplazamiento } from '@/modulos/desplazamientos/esquema'
import { guardarDesplazamiento } from '@/modulos/desplazamientos/servicio'
import { fecha } from '@/modulos/dinero/fechas'
import { esquemaRecurrente } from '@/modulos/recurrentes/esquema'
import { generarRecurrentes, repetirGasto } from '@/modulos/recurrentes/servicio'
import { esquemaContacto } from '@/modulos/contactos/esquema'
import { euros } from '@/modulos/dinero/calculo'
import { revisarNifContacto } from '@/modulos/nif/calculo'
import { NoSePuede, SinPermiso } from '@/modulos/permisos/calculo'
import { conErrores, procesar } from '@/modulos/sesion/acciones'
import { exigirArea, exigirGastos, exigirId } from '@/modulos/sesion/servicio'
import { esquemaCobro } from '@/modulos/ventas/esquema'
import { t } from '@/textos'
import { aGuardado } from './preparar'

const seguir = async (empresaId: string) => (await exigirGastos(empresaId, 'cambiar')).contexto
const decir = (e: unknown): string => {
  if (e instanceof NoSePuede || e instanceof SinPermiso) return e.message
  throw e
}

export type GastoGuardado = { id: string | null; errores: Record<string, string>; mensaje?: string; faltas: { cual: FaltaGasto; texto: string }[]; duplicados: { id: string; motivo: MotivoDuplicado; texto: string; /** De otra persona: no puede abrirlo. */ ajeno: boolean }[] }

/** Kilómetros y dietas. Se guarda igual que un gasto. */
export async function guardarViaje(empresaId: string, id: string | null, datos: EntradaDesplazamiento): Promise<GastoGuardado> {
  const c = await seguir(empresaId), vacio: GastoGuardado = { id, faltas: [], duplicados: [], errores: {} }
  const v = esquemaDesplazamiento.safeParse(datos)
  if (!v.success) return { ...vacio, errores: Object.fromEntries(v.error.issues.map((i) => [i.path.join('.'), i.message])) }
  try {
    return aGuardado((await obtenerGasto(c, await guardarDesplazamiento(c, id && exigirId(id), v.data)))!)
  } catch (e) {
    return { ...vacio, mensaje: decir(e) }
  }
}

export async function repetir(empresaId: string, id: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const { contexto } = await exigirArea(empresaId, 'gastos', 'cambiar')
  const r = await procesar(esquemaRecurrente, datos, async (v) => {
    await repetirGasto(contexto, exigirId(id), v)
    await generarRecurrentes(contexto)
    return { ok: true, mensaje: t('recurrentes.hecho', { fecha: fecha(v.proxima) }) }
  })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}

/** Guarda mientras se escribe. No avisa a las demás pantallas: el editor lo hace al salir. */
export async function guardar(empresaId: string, id: string | null, datos: EntradaGasto): Promise<GastoGuardado> {
  const c = await seguir(empresaId), vacio: GastoGuardado = { id, faltas: [], duplicados: [], errores: {} }
  const v = esquemaGasto.safeParse(datos)
  if (!v.success) return { ...vacio, errores: Object.fromEntries(v.error.issues.map((i) => [i.path.join('.'), i.message])) }
  try {
    return aGuardado((await obtenerGasto(c, await guardarGasto(c, id && exigirId(id), v.data)))!)
  } catch (e) {
    return { ...vacio, mensaje: decir(e) }
  }
}

export async function confirmar(empresaId: string, id: string): Promise<Resultado> {
  const c = await seguir(empresaId)
  try {
    await confirmarGasto(c, exigirId(id))
  } catch (e) {
    return { mensaje: decir(e) }
  }
  revalidatePath('/', 'layout')
  redirect(`/e/${empresaId}/compras/gastos/${id}?confirmado=si`)
}

export async function reabrir(empresaId: string, id: string): Promise<Resultado> {
  const c = await seguir(empresaId)
  try {
    await reabrirGasto(c, exigirId(id))
  } catch (e) {
    return { mensaje: decir(e) }
  }
  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function papelera(empresaId: string, id: string, dentro: boolean) {
  await papeleraGasto(await seguir(empresaId), exigirId(id), dentro)
  revalidatePath('/', 'layout')
  redirect(`/e/${empresaId}/compras/gastos${dentro ? '' : `/${id}`}`)
}

export async function pagar(empresaId: string, id: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const { contexto } = await exigirArea(empresaId, 'gastos', 'cambiar')
  const r = await procesar(esquemaCobro, datos, async (v) => {
    const { queda } = await registrarPago(contexto, exigirId(id), v)
    return { ok: true, mensaje: queda ? t('pagos.quedan', { pendiente: euros(queda) }) : t('pagos.hecho') }
  })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}

export async function anular(empresaId: string, pagoId: string): Promise<Resultado> {
  const { contexto } = await exigirArea(empresaId, 'gastos', 'cambiar')
  try {
    await anularPago(contexto, exigirId(pagoId))
  } catch (e) {
    return { mensaje: decir(e) }
  }
  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function proveedor(empresaId: string, id: string): Promise<ProveedorElegido | null> {
  return datosProveedor(await seguir(empresaId), exigirId(id))
}

/** Alta rápida desde el gasto. Con un NIF que ya existe, se usa el contacto que lo tiene. */
export async function nuevoProveedor(empresaId: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const c = await seguir(empresaId)
  return procesar(esquemaContacto, datos, async (v) => {
    if (v.nif && v.pais === 'ES' && datos.get('nifConfirmado') !== v.nif && revisarNifContacto(v.nif, v.tipo) === 'dudoso') {
      const r = conErrores(datos, { nif: t('nif.dudoso') })
      return { ...r, valores: { ...r.valores, nif: v.nif, nifDudoso: v.nif } }
    }
    return { ok: true, creado: { id: await crearProveedor(c, v) } }
  })
}
