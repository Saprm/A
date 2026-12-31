'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { Accion, Resultado } from '@/componentes/formulario'
import { esquemaContacto, type DatosContacto } from '@/modulos/contactos/esquema'
import { leerCampos } from '@/modulos/contactos/ficha'
import { contactoConNif, crearContacto, editarContacto, obtenerContacto, papeleraContacto } from '@/modulos/contactos/servicio'
import type { Contexto } from '@/db/conexion'
import { revisarNifContacto } from '@/modulos/nif/calculo'
import { conErrores, procesar } from '@/modulos/sesion/acciones'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

/** NIF repetido o con un control que no cuadra: se avisa, y la persona puede guardarlo igualmente. */
async function dudas(c: Contexto, v: DatosContacto, datos: FormData, id?: string): Promise<Resultado | null> {
  if (!v.nif || datos.get('nifConfirmado') === v.nif) return null
  if (id && (await obtenerContacto(c, id))?.nif === v.nif) return null
  const otro = await contactoConNif(c, v.nif, id)
  const mensaje = otro ? t('contactos.repetido', { nombre: otro.razonSocial }) : v.pais === 'ES' && revisarNifContacto(v.nif, v.tipo) === 'dudoso' ? t('nif.dudoso') : null
  if (!mensaje) return null
  const r = conErrores(datos, { nif: mensaje })
  return { ...r, valores: { ...r.valores, nif: v.nif, nifDudoso: v.nif, nifRepetido: otro ? 'si' : '' } }
}

async function guardar(empresaId: string, datos: FormData, id?: string) {
  const { contexto } = await exigirArea(empresaId, 'ventas', 'cambiar')
  const r = await procesar(esquemaContacto, datos, async (v) => {
    const campos = await leerCampos(contexto, datos)
    if (Object.keys(campos.errores).length) return conErrores(datos, campos.errores)
    const duda = await dudas(contexto, v, datos, id)
    if (duda) return duda
    const todo = { ...v, campos: campos.valores }
    if (id) await editarContacto(contexto, id, todo)
    return { ok: true, mensaje: t('comun.guardado'), creado: { id: id ?? await crearContacto(contexto, todo) } }
  })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}

export async function crear(empresaId: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const r = await guardar(empresaId, datos)
  if (r.ok) redirect(`/e/${empresaId}/contactos/${r.creado!.id}`)
  return r
}
/** Desde la factura: no cambia de pantalla ni la vuelve a cargar, para no perder lo que se está escribiendo. */
export async function crearSinSalir(empresaId: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const { contexto } = await exigirArea(empresaId, 'ventas', 'cambiar')
  return procesar(esquemaContacto, datos, async (v) => (await dudas(contexto, v, datos)) ?? { ok: true, creado: { id: await crearContacto(contexto, v) } })
}
export async function editar(empresaId: string, id: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  return guardar(empresaId, datos, id)
}
export async function papelera(empresaId: string, id: string, dentro: boolean) {
  const { contexto } = await exigirArea(empresaId, 'ventas', 'cambiar')
  await papeleraContacto(contexto, id, dentro)
  revalidatePath('/', 'layout')
  if (dentro) redirect(`/e/${empresaId}/contactos`)
}
