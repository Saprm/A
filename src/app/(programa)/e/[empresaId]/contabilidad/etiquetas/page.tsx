import { ChevronLeft, ChevronRight, Tags } from 'lucide-react'
import Link from '@/componentes/enlace'
import { celda, Th, Vacio, type Parametros } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { cx, Panel, Pildora } from '@/componentes/ui'
import { importe } from '@/modulos/dinero/calculo'
import { hoy } from '@/modulos/dinero/fechas'
import { resultadoPorEtiquetas } from '@/modulos/etiquetas/servicio'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { CambiarEtiqueta, CambiarGrupo, NuevaEtiqueta, NuevoGrupo } from './controles'

export const metadata = { title: t('etiquetas.titulo') }

export default async function Etiquetas({ params, searchParams }: { params: Promise<{ empresaId: string }>; searchParams: Promise<Parametros> }) {
  const { empresaId } = await params, p = await searchParams, { contexto, cambia } = await exigirArea(empresaId, 'contabilidad'), anio = /^(19|20|21)\d\d$/.test(p.anio ?? '') ? Number(p.anio) : Number(hoy().slice(0, 4))
  const grupos = await resultadoPorEtiquetas(contexto, `${anio}-01-01`, `${anio}-12-31`), flecha = 'grid size-9 pulsable place-items-center rounded-full text-suave hover:bg-tinte'
  return (
    <>
      <Titulo titulo={t('etiquetas.titulo')} texto={t('etiquetas.texto')} ayuda={t('etiquetas.ayuda')}>{cambia && grupos.length > 0 && <NuevoGrupo empresaId={empresaId} />}</Titulo>
      {!grupos.length ? <Vacio Icono={Tags} titulo={t('etiquetas.vacio')} texto={t('etiquetas.vacioTexto')}>{cambia && <NuevoGrupo empresaId={empresaId} />}</Vacio> : <>
        <nav aria-label={t('activos.anio')} className="flex items-center gap-2"><Link href={`?anio=${anio - 1}`} scroll={false} aria-label={t('meses.ano', { anio: anio - 1 })} className={flecha}><ChevronLeft size={16} aria-hidden /></Link><strong className="text-lg tabular-nums">{anio}</strong><Link href={`?anio=${anio + 1}`} scroll={false} aria-label={t('meses.ano', { anio: anio + 1 })} className={flecha}><ChevronRight size={16} aria-hidden /></Link></nav>
        {grupos.map((g) => (
          <Panel key={g.id}><div className="mb-2 flex flex-wrap items-center gap-2"><h2 className="text-lg font-semibold">{g.nombre}</h2>{cambia && <><CambiarGrupo empresaId={empresaId} id={g.id} nombre={g.nombre} /><span className="flex-1" /><NuevaEtiqueta empresaId={empresaId} grupoId={g.id} grupo={g.nombre} /></>}</div>
            <table className="w-full"><thead><tr><Th>{t('etiquetas.etiqueta')}</Th><Th derecha className="max-sm:hidden">{t('etiquetas.ingresos')}</Th><Th derecha className="max-sm:hidden">{t('etiquetas.gastos')}</Th><Th derecha>{t('etiquetas.resultado')}</Th></tr></thead>
              <tbody className="divide-y divide-linea tabular-nums">{[...g.filas, { id: '', nombre: t('etiquetas.sin'), activa: true, ...g.sinEtiqueta }].map((x) => { const r = x.ingresos - x.gastos; return (
                <tr key={x.id}><th scope="row" className={cx(celda, 'text-left font-medium', !x.id && 'font-normal text-suave')}><span className="flex flex-wrap items-center gap-1.5"><span className="break-words">{x.nombre}</span>{x.id && cambia && <CambiarEtiqueta empresaId={empresaId} grupoId={g.id} id={x.id} nombre={x.nombre} activa={x.activa} />}{!x.activa && <Pildora tono="neutro">{t('etiquetas.inactiva')}</Pildora>}</span>
                  <span className="block text-sm font-normal text-suave sm:hidden">{t('etiquetas.ingresos')} {importe(x.ingresos)}, {t('etiquetas.gastos').toLowerCase()} {importe(x.gastos)}</span></th>
                  <td className={cx(celda, 'text-right max-sm:hidden')}>{importe(x.ingresos)}</td><td className={cx(celda, 'text-right max-sm:hidden')}>{importe(x.gastos)}</td><td className={cx(celda, 'text-right font-semibold', r < 0n && 'text-error')}>{importe(r)}</td></tr>) })}</tbody></table></Panel>
        ))}</>}
    </>
  )
}
