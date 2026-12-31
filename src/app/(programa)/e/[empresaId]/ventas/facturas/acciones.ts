'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { Accion, Resultado } from '@/componentes/formulario'
import { obtenerContacto } from '@/modulos/contactos/servicio'
import { euros } from '@/modulos/dinero/calculo'
import { zonaCliente, type ZonaCliente } from '@/modulos/paises'
import { NoSePuede, SinPermiso } from '@/modulos/permisos/calculo'
import { procesar } from '@/modulos/sesion/acciones'
import { exigirArea } from '@/modulos/sesion/servicio'
import { esquemaBorrador, esquemaCobro, esquemaRectificar, type EntradaBorrador } from '@/modulos/ventas/esquema'
import type { FaltaPrevio } from '@/modulos/previos/servicio'
import { pdfFactura } from '@/modulos/ventas/pdf'
import { anularCobro, emitirFactura, guardarBorrador, obtenerFactura, papeleraFactura, crearRectificativa, devolverDinero, registrarCobro } from '@/modulos/ventas/servicio'
import { textoFalta, type Falta } from '@/modulos/ventas/faltas'
import { t } from '@/textos'

const seguir = (empresaId: string) => exigirArea(empresaId, 'ventas', 'cambiar')

export type Guardado = { id: string | null; faltas: { cual: Falta | FaltaPrevio; texto: string }[]; errores: Record<string, string>; mensaje?: string }

const decir = (e: unknown): string => {
  if (e instanceof NoSePuede || e instanceof SinPermiso) return e.message
  throw e
}

/** Guarda mientras se escribe. No avisa a las demás pantallas: el editor lo hace al salir, para no interrumpir. */
export async function guardar(empresaId: string, id: string | null, datos: EntradaBorrador): Promise<Guardado> {
  const { contexto } = await seguir(empresaId)
  const v = esquemaBorrador.safeParse(datos)
  if (!v.success) return { id, faltas: [], errores: Object.fromEntries(v.error.issues.map((i) => [i.path.join('.'), i.message])) }
  try {
    const nuevo = await guardarBorrador(contexto, id, v.data)
    const f = (await obtenerFactura(contexto, nuevo))!
    return { id: nuevo, errores: {}, faltas: f.faltas.map((cual) => ({ cual, texto: textoFalta(cual, f) })) }
  } catch (e) {
    return { id, faltas: [], errores: {}, mensaje: decir(e) }
  }
}

export async function emitir(empresaId: string, id: string): Promise<Resultado> {
  const { contexto } = await seguir(empresaId)
  try {
    await emitirFactura(contexto, id)
  } catch (e) {
    return { mensaje: decir(e) }
  }
  // La factura ya está emitida. Si el PDF fallara ahora, se vuelve a hacer al descargarlo
  await pdfFactura((await obtenerFactura(contexto, id))!).catch((e) => console.error('No se ha podido guardar el PDF:', e))
  revalidatePath('/', 'layout')
  redirect(`/e/${empresaId}/ventas/facturas/${id}?emitida=si`)
}

export async function papelera(empresaId: string, id: string, dentro: boolean) {
  const { contexto } = await seguir(empresaId)
  await papeleraFactura(contexto, id, dentro)
  revalidatePath('/', 'layout')
  redirect(`/e/${empresaId}/ventas/facturas${dentro ? '' : `/${id}`}`)
}

export async function cobrar(empresaId: string, id: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const { contexto } = await seguir(empresaId)
  const r = await procesar(esquemaCobro, datos, async (v) => {
    const { pendiente } = await registrarCobro(contexto, id, v)
    return { ok: true, mensaje: pendiente > 0n ? t('cobros.quedan', { pendiente: euros(pendiente) }) : t('cobros.hecho') }
  })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}

export async function devolver(empresaId: string, id: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const { contexto } = await seguir(empresaId)
  const r = await procesar(esquemaCobro, datos, async (v) => {
    const { queda } = await devolverDinero(contexto, id, v)
    return { ok: true, mensaje: queda > 0n ? t('devoluciones.quedan', { importe: euros(queda) }) : t('devoluciones.hecha') }
  })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}

/** Prepara la rectificativa en borrador y la abre. */
export async function corregir(empresaId: string, id: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const { contexto } = await seguir(empresaId)
  const r = await procesar(esquemaRectificar, datos, async (v) => ({ ok: true, creado: { id: await crearRectificativa(contexto, id, v) } }))
  if (!r.ok) return r
  revalidatePath('/', 'layout')
  redirect(`/e/${empresaId}/ventas/facturas/${r.creado!.id}`)
}

export async function anular(empresaId: string, cobroId: string): Promise<Resultado> {
  const { contexto } = await seguir(empresaId)
  try {
    await anularCobro(contexto, cobroId)
  } catch (e) {
    return { mensaje: decir(e) }
  }
  revalidatePath('/', 'layout')
  return { ok: true }
}

export type ClienteElegido = { id: string; nombre: string; nif: string | null; formaPago: EntradaBorrador['formaPago']; dias: number; retencion: string | null; recargo: boolean; zona: ZonaCliente; tarifa: string | null; direcciones: { id: string; nombre: string }[] }
export async function datosCliente(empresaId: string, id: string): Promise<ClienteElegido | null> {
  const { contexto } = await seguir(empresaId)
  const k = await obtenerContacto(contexto, id)
  return k && { id: k.id, nombre: k.razonSocial, nif: k.nif, formaPago: k.formaPago, dias: k.diasVencimiento, retencion: k.retencion, recargo: k.recargo, zona: zonaCliente(k.pais, k.codigoPostal), tarifa: k.tarifa, direcciones: k.direcciones }
}
