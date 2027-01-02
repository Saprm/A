import { notFound } from 'next/navigation'
import type { Parametros } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { listarActivos } from '@/modulos/activos/servicio'
import { tablaDe, tipoDeCuenta } from '@/modulos/activos/tipos'
import { aEuros, paraEditar } from '@/modulos/dinero/calculo'
import { hoy } from '@/modulos/dinero/fechas'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { FormularioActivo } from '../formulario'

export const metadata = { title: t('activos.nuevo') }

export default async function NuevoActivo({ params, searchParams }: { params: Promise<{ empresaId: string }>; searchParams: Promise<Parametros> }) {
  const { empresaId } = await params, { compra, cuenta } = await searchParams, { contexto, empresa } = await exigirArea(empresaId, 'contabilidad', 'cambiar')
  const s = compra ? (await listarActivos(contexto)).sinFicha.find((x) => x.compraId === compra && x.cuenta === cuenta) : undefined
  if (compra && !s) notFound()
  return (
    <>
      <Titulo titulo={t('activos.nuevo')} texto={s ? t('activos.deCompra', { codigo: s.codigo }) : t('activos.nuevoTexto')} ayuda={t('activos.ayuda')} />
      <FormularioActivo empresaId={empresaId} id={null} tabla={tablaDe(empresa.tipo)} inicial={{ nombre: s?.concepto ?? '', tipo: s ? tipoDeCuenta(s.cuenta) : 'maquinaria', valor: s ? paraEditar(aEuros(s.valor), 2) : '', fechaCompra: s?.fecha ?? hoy(), inicio: s?.fecha ?? hoy(), modo: 'anios', vida: '', compraId: s?.compraId ?? '', cuenta: s?.cuenta ?? '' }} />
    </>
  )
}
