import { BookOpen, Download } from 'lucide-react'
import { AsientoTabla } from '@/componentes/asiento'
import { Fechas, Filtros } from '@/componentes/filtros'
import { conFiltros, leerPagina, Paginas, Vacio, type Parametros } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { estiloBoton, Panel } from '@/componentes/ui'
import { explicar } from '@/modulos/contabilidad/porque'
import { datosPorque, listarAsientos, POR_PAGINA } from '@/modulos/contabilidad/servicio'
import { esFecha } from '@/modulos/dinero/fechas'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

export const metadata = { title: t('contabilidad.diario') }

export default async function Diario({ params, searchParams }: { params: Promise<{ empresaId: string }>; searchParams: Promise<Parametros> }) {
  const { empresaId } = await params
  const p = await searchParams
  const { contexto } = await exigirArea(empresaId, 'contabilidad')
  const f = { q: p.q, desde: p.desde && esFecha(p.desde) ? p.desde : undefined, hasta: p.hasta && esFecha(p.hasta) ? p.hasta : undefined }
  const { filas, cuantos } = await listarAsientos(contexto, { ...f, pagina: leerPagina(p) })
  const datos = await datosPorque(contexto, filas.map((a) => a.documentoId))
  const vacio = !cuantos && !f.q && !f.desde && !f.hasta
  return (
    <>
      <Titulo titulo={t('contabilidad.diario')} texto={t('contabilidad.diarioTexto')} ayuda={t('contabilidad.ayudaDiario')} />
      {vacio ? <Vacio Icono={BookOpen} titulo={t('contabilidad.vacio')} texto={t('contabilidad.vacioTexto')} /> : <>
        <Panel><Filtros q={p.q} buscar={t('comun.buscar')}><Fechas desde={f.desde} hasta={f.hasta} /><a href={`/e/${empresaId}/exportar${conFiltros(f, { que: 'asientos' })}`} className={estiloBoton()}><Download size={16} aria-hidden />{t('comun.exportar')}</a></Filtros></Panel>
        {filas.map((a) => <AsientoTabla key={a.id} a={a} empresaId={empresaId} porque={explicar(a, datos.get(a.documentoId)!)} conFactura />)}
        {!filas.length && <p className="text-suave">{t('comun.sinResultados')}</p>}
        <Paginas p={p} cuantos={cuantos} porPagina={POR_PAGINA} />
      </>}
    </>
  )
}
