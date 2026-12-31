'use server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import type { Accion } from '@/componentes/formulario'
import { esquemaEmail, esquemaWhatsapp } from '@/modulos/envios/esquema'
import { anotarWhatsapp, enviarEmail, type Cual } from '@/modulos/envios/servicio'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { procesar } from '@/modulos/sesion/acciones'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

const esquemaCual = z.object({ de: z.enum(['factura', 'previo']), id: z.uuid() })

export async function enviar(empresaId: string, cual: Cual, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const { contexto } = await exigirArea(empresaId, 'ventas', 'cambiar')
  const r = await procesar(esquemaEmail, datos, async (v) => {
    await enviarEmail(contexto, esquemaCual.parse(cual), v)
    return { ok: true, mensaje: t('envios.enviado', { para: v.para.join(', ') }) }
  })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}

export async function whatsappAbierto(empresaId: string, cual: Cual, d: z.input<typeof esquemaWhatsapp>) {
  const { contexto } = await exigirArea(empresaId, 'ventas', 'cambiar')
  const v = esquemaWhatsapp.safeParse(d)
  if (!v.success) return
  try {
    await anotarWhatsapp(contexto, esquemaCual.parse(cual), v.data)
  } catch (e) {
    if (!(e instanceof NoSePuede)) throw e
  }
  revalidatePath('/', 'layout')
}
