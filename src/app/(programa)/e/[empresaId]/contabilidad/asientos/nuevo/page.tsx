import { Titulo } from '@/componentes/pagina'
import type { Parametros } from '@/componentes/listado'
import { cuentasParaElegir, listarPlantillas } from '@/modulos/contabilidad/manuales'
import { obtenerAsiento } from '@/modulos/contabilidad/servicio'
import { aEuros, paraEditar } from '@/modulos/dinero/calculo'
import { hoy } from '@/modulos/dinero/fechas'
import { exigirArea, exigirId } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { EditorAsiento } from '../editor'

export const metadata = { title: t('manuales.nuevo') }

export default async function NuevoAsiento({ params, searchParams }: { params: Promise<{ empresaId: string }>; searchParams: Promise<Parametros> }) {
  const { empresaId } = await params, { de } = await searchParams
  const { contexto } = await exigirArea(empresaId, 'contabilidad', 'cambiar')
  const [cuentas, plantillas, modelo] = await Promise.all([cuentasParaElegir(contexto), listarPlantillas(contexto), de ? obtenerAsiento(contexto, exigirId(de)) : null])
  const cifra = (x: bigint) => (x ? paraEditar(aEuros(x), 2) : '')
  return (
    <>
      <Titulo titulo={t('manuales.nuevo')} texto={t('manuales.texto')} ayuda={t('manuales.ayuda')} />
      <EditorAsiento key={de ?? ''} empresaId={empresaId} id={null} cuentas={cuentas} plantillas={plantillas} recuperar={!modelo} inicial={{ fecha: hoy(), concepto: modelo?.concepto ?? '', apuntes: modelo?.apuntes.map((a) => ({ cuenta: a.cuenta, debe: cifra(a.debe), haber: cifra(a.haber) })) ?? [] }} />
    </>
  )
}
