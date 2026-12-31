'use server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import type { Accion, Resultado } from '@/componentes/formulario'
import { CLASES_FACTURA } from '@/modulos/ventas/tipos'
import { COLORES } from '@/modulos/ventas/colores'
import { editarFacturacion } from '@/modulos/empresas/servicio'
import { comprobarCadena } from '@/modulos/facturacion/servicio'
import { ibanCorrecto, normalizarIban } from '@/modulos/iban'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { procesar } from '@/modulos/sesion/acciones'
import { exigirAjustes } from '@/modulos/sesion/servicio'
import { cambiarSerie, crearSerie } from '@/modulos/ventas/servicio'
import { t } from '@/textos'

/** Imagen ya reducida en el navegador. Se comprueba que por dentro es de verdad un PNG o un JPG. */
const logo = z.string().max(400_000, t('errores.logo')).refine((v) => {
  const m = v.match(/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+=*)$/)
  if (!m) return v === '' || v === 'igual'
  const b = Buffer.from(m[2]!, 'base64')
  return m[1] === 'png' ? b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' : b.subarray(0, 3).toString('hex') === 'ffd8ff'
}, t('errores.logo'))

const esquema = z.object({
  logo, colorFactura: z.enum(COLORES.map((c) => c.valor), t('errores.color')),
  iban: z.string().transform((v) => normalizarIban(v) || null).refine((v) => !v || ibanCorrecto(v), t('errores.iban')),
  tiqueAmplio: z.enum(['si', 'no']).transform((v) => v === 'si'),
  pieFactura: z.string().trim().max(300, t('errores.largo', { max: 300 })).transform((v) => v || null),
})

export async function guardarAspecto(empresaId: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const { contexto } = await exigirAjustes(empresaId)
  const r = await procesar(esquema, datos, async ({ logo, ...v }) => {
    await editarFacturacion(contexto, { ...v, ...(logo === 'igual' ? {} : { logo: logo || null }) })
    return { ok: true, mensaje: t('comun.guardado') }
  })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}

const serie = z.object({ clase: z.enum(CLASES_FACTURA),  nombre: z.string().trim().min(1, t('errores.nombre')).max(60, t('errores.largo', { max: 60 })), prefijo: z.string().trim().toUpperCase().regex(/^[A-Z]{1,5}$/, t('errores.prefijo')) })

export async function anadirSerie(empresaId: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const { contexto } = await exigirAjustes(empresaId)
  const r = await procesar(serie, datos, async (v) => { await crearSerie(contexto, v); return { ok: true, mensaje: t('series.hecha') } })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}

export async function tocarSerie(empresaId: string, id: string, cambio: 'habitual' | 'activar' | 'desactivar'): Promise<Resultado> {
  const { contexto } = await exigirAjustes(empresaId)
  try {
    await cambiarSerie(contexto, id, cambio === 'habitual' ? { predeterminada: true } : { activa: cambio === 'activar' })
  } catch (e) {
    if (e instanceof NoSePuede) return { mensaje: e.message }
    throw e
  }
  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function comprobar(empresaId: string): Promise<Resultado> {
  const { contexto } = await exigirAjustes(empresaId)
  const r = await comprobarCadena(contexto)
  revalidatePath('/', 'layout')
  return r.bien ? { ok: true, mensaje: t('ajustesFacturas.bien', { n: r.registros }) } : { mensaje: t('ajustesFacturas.mal', { codigo: r.factura! }) }
}
