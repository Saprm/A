'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { Accion } from '@/componentes/formulario'
import { esquemaEmpresa } from '@/modulos/empresas/esquema'
import { crearEmpresa, editarEmpresa, enviarAPapelera, recuperarEmpresa } from '@/modulos/empresas/servicio'
import { controlDudoso } from '@/modulos/empresas/dudoso'
import { borrarEjemplo, crearEjemplo, crearEjemploAutonomo } from '@/modulos/ejemplo/servicio'
import { procesar } from '@/modulos/sesion/acciones'
import { contextoUsuario, exigirAjustes } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

export const crear: Accion = async (_, datos) => {
  const c = await contextoUsuario()
  let id = ''
  const r = await procesar(esquemaEmpresa, datos, async (v) => {
    const aviso = controlDudoso(v, datos)
    if (aviso) return aviso
    id = await crearEmpresa(c, v, { plan: datos.get('plan') === 'normal' ? 'normal' : 'pymes', modo: v.tipo === 'autonomo' && datos.get('modo') !== 'completa' ? 'simplificada' : 'completa' })
    return { ok: true }
  })
  if (r.ok) redirect(`/e/${id}/inicio`)
  return r
}

export async function editar(empresaId: string, ...[, datos]: Parameters<Accion>): ReturnType<Accion> {
  const { contexto } = await exigirAjustes(empresaId)
  const r = await procesar(esquemaEmpresa, datos, async (v) => {
    const aviso = controlDudoso(v, datos)
    if (aviso) return aviso
    await editarEmpresa(contexto, v)
    return { ok: true, mensaje: t('comun.guardado') }
  })
  if (r.ok) revalidatePath('/', 'layout')
  return r
}

export async function papelera(empresaId: string) {
  const { contexto } = await exigirAjustes(empresaId)
  await enviarAPapelera(contexto)
  redirect('/empresas')
}

export async function recuperar(empresaId: string) {
  // El servicio y la base de datos comprueban que es administrador de esa empresa
  await recuperarEmpresa({ ...(await contextoUsuario()), empresaId: String(empresaId) })
  revalidatePath('/', 'layout')
}

export async function crearDeEjemplo(cual: 'sociedad' | 'autonomo') {
  const id = await (cual === 'autonomo' ? crearEjemploAutonomo : crearEjemplo)(await contextoUsuario())
  revalidatePath('/', 'layout')
  redirect(`/e/${id}/inicio`)
}

export async function borrarDeEjemplo(empresaId: string) {
  const { contexto } = await exigirAjustes(empresaId)
  await borrarEjemplo(contexto)
  revalidatePath('/', 'layout')
  redirect('/empresas')
}
