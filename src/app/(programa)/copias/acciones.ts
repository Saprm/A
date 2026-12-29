'use server'
import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { entorno } from '@/config/entorno'
import type { Accion, Resultado } from '@/componentes/formulario'
import { agruparClave } from '@/modulos/copias/calculo'
import { confirmarClaveGuardada, ErrorCarpeta, guardarSegundaUbicacion, hacerCopia } from '@/modulos/copias/servicio'
import { auth } from '@/modulos/sesion/auth'
import { exigirPropietario } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

export async function copiarAhora(): Promise<Resultado> {
  await exigirPropietario()
  try {
    const c = await hacerCopia('manual')
    return { ok: true, mensaje: c.segunda === 'error' ? `${t('copias.hecha')} ${t('avisosCopias.segunda_fallida')}.` : t('copias.hecha') }
  } catch (e) {
    console.error('Copia fallida:', e)
    return { mensaje: t('copias.fallo') }
  } finally {
    revalidatePath('/copias')
  }
}

export const guardarCarpeta: Accion = async (_, datos) => {
  await exigirPropietario()
  const carpeta = String(datos.get('carpeta') ?? '')
  try {
    await guardarSegundaUbicacion(carpeta)
  } catch (e) {
    if (!(e instanceof ErrorCarpeta)) throw e
    const errores = { absoluta: 'copias.carpetaAbsoluta', misma: 'copias.carpetaMisma', sin_acceso: 'copias.carpetaSinAcceso' } as const
    return { errores: { carpeta: t(errores[e.message as keyof typeof errores]) }, valores: { carpeta } }
  }
  revalidatePath('/copias')
  return { ok: true, mensaje: t(carpeta.trim() ? 'copias.segundaGuardada' : 'comun.guardado') }
}

/** Abre todas las copias, así que pide otra vez la contraseña. */
export async function verClave(_: Resultado, datos: FormData): Promise<Resultado & { clave?: string }> {
  await exigirPropietario()
  const bien = await auth().api.verifyPassword({ body: { password: String(datos.get('contrasena') ?? '') }, headers: await headers() }).catch(() => null)
  if (!bien?.status) return { errores: { contrasena: t('errores.claveActual') } }
  return { ok: true, clave: agruparClave(entorno.claveCopias) }
}

export async function claveGuardada() {
  await exigirPropietario()
  await confirmarClaveGuardada()
  revalidatePath('/copias')
}
