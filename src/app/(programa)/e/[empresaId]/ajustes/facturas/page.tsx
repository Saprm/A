import { Titulo } from '@/componentes/pagina'
import { Panel, Pildora } from '@/componentes/ui'
import { hoy } from '@/modulos/dinero/fechas'
import { estadoCadena } from '@/modulos/facturacion/servicio'
import { ibanEnGrupos } from '@/modulos/iban'
import { exigirAjustes } from '@/modulos/sesion/servicio'
import { COLORES } from '@/modulos/ventas/colores'
import { listarSeries } from '@/modulos/ventas/servicio'
import { fechaHora, t } from '@/textos'
import { AccionesSerie, AnadirSerie, Aspecto, Comprobar } from './controles'

export const metadata = { title: t('ajustes.facturas') }

export default async function AjustesFacturas({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { empresa: e, contexto } = await exigirAjustes(empresaId)
  const [series, cadena] = await Promise.all([listarSeries(contexto), estadoCadena(contexto)])
  const anio = hoy().slice(2, 4), ultima = cadena.eventos.find((x) => x.tipo !== 'inicio')
  return (
    <>
      <Titulo titulo={t('ajustes.facturas')} texto={t('ajustesFacturas.texto')} ayuda={t('ajustesFacturas.ayuda')} />
      <Panel><h2 className="mb-4 text-lg font-semibold">{t('ajustesFacturas.aspecto')}</h2>
        <Aspecto empresaId={empresaId} logo={e.logo} inicial={{ iban: e.iban ? ibanEnGrupos(e.iban) : '', colorFactura: e.colorFactura ?? COLORES[0].valor, pieFactura: e.pieFactura ?? '', tiqueAmplio: e.tiqueAmplio ? 'si' : 'no' }} /></Panel>
      <Panel>
        <div className="flex flex-wrap items-start gap-3"><div className="min-w-0 flex-1 basis-60"><h2 className="text-lg font-semibold">{t('series.titulo')}</h2><p className="mt-1 text-suave">{t('series.texto')}</p></div><AnadirSerie empresaId={empresaId} anio={anio} /></div>
        <ul className="mt-3 divide-y divide-linea">{series.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 py-2.5"><span className="min-w-0 flex-1"><span className="font-semibold">{s.nombre}</span><span className="block text-sm text-suave">{t(`clasesSerie.${s.clase}`)}. {t('series.ejemplo', { codigo: `${s.prefijo}${anio}-0001` })}</span></span>
            {s.predeterminada ? <Pildora tono="correcto">{t('series.habitual')}</Pildora> : <>{!s.activa && <Pildora tono="aviso">{t('series.inactiva')}</Pildora>}<AccionesSerie empresaId={empresaId} id={s.id} nombre={s.nombre} activa={s.activa} /></>}</li>
        ))}</ul>
      </Panel>
      <Panel className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-1 basis-72"><h2 className="text-lg font-semibold">{t('ajustesFacturas.cadena')}</h2><p className="mt-1 max-w-prose text-suave">{t('ajustesFacturas.cadenaTexto')}</p>
          <p className="mt-2 text-sm">{t('ajustesFacturas.registros', { n: cadena.registros })}{ultima && `. ${t('ajustesFacturas.ultima', { fecha: fechaHora(new Date(ultima.generadoEn)) })}`}</p></div>
        <Comprobar empresaId={empresaId} />
      </Panel>
    </>
  )
}
