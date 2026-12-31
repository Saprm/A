import { Titulo } from '@/componentes/pagina'
import { Aviso, Panel, Pildora } from '@/componentes/ui'
import { avisosCopias, listarCopias, segundaUbicacion } from '@/modulos/copias/servicio'
import { exigirPropietario } from '@/modulos/sesion/servicio'
import { fechaHora, tamano, t } from '@/textos'
import { ClaveRecuperacion, CopiarAhora, SegundaUbicacion } from './controles'

export const metadata = { title: t('ajustes.copias') }

export default async function Copias() {
  await exigirPropietario()
  const [copias, avisos, segunda] = await Promise.all([listarCopias(), avisosCopias(), segundaUbicacion()])
  const graves = avisos.filter((a) => a === 'ultima_fallida' || a === 'atrasada' || a === 'segunda_fallida')
  const celda = 'border-b border-linea py-3 pr-4'
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={t('ajustes.copias')} texto={t('copias.texto')} ayuda={t('copias.ayuda')} />
      {graves.map((a) => <Aviso key={a} tono="error">{t(`avisosCopias.${a}`)}</Aviso>)}
      <CopiarAhora />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel><SegundaUbicacion actual={segunda ?? ''} /></Panel>
        <Panel><ClaveRecuperacion guardada={!avisos.includes('clave_sin_guardar')} /></Panel>
      </div>
      <Panel>
        <h2 className="mb-3 text-lg font-semibold">{t('copias.lista')}</h2>
        {!copias.length ? <p className="text-suave">{t('copias.vacio')}</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left whitespace-nowrap">
              <thead className="text-sm text-suave"><tr>
                {[t('copias.fecha'), t('copias.tipo'), t('copias.estado'), t('copias.segunda')].map((x) => <th key={x} scope="col" className={`${celda} font-medium`}>{x}</th>)}
                <th scope="col" className={`${celda} text-right font-medium`}>{t('copias.tamano')}</th><th scope="col" className={celda}><span className="sr-only">{t('copias.descargar')}</span></th>
              </tr></thead>
              <tbody>{copias.map((c) => (
                <tr key={c.clave}>
                  <th scope="row" className={`${celda} font-medium`}>{fechaHora(c.fecha)}</th><td className={celda}>{t(`tiposCopia.${c.tipo}`)}</td>
                  <td className={celda}><Pildora tono={c.correcta ? 'correcto' : 'error'}>{t(c.correcta ? 'copias.correcta' : 'copias.fallida')}</Pildora></td>
                  <td className={celda}>{c.segunda && <Pildora tono={c.segunda === 'correcta' ? 'correcto' : c.segunda === 'error' ? 'error' : 'aviso'}>{t(`segundas.${c.segunda}`)}</Pildora>}</td>
                  <td className={`${celda} text-right`}>{c.bytes !== null && tamano(c.bytes)}</td>
                  <td className={`${celda} pr-0 text-right`}>{c.archivo && <a href={`/api/copias/${c.archivo}`} download className="inline-flex min-h-10 items-center rounded-full px-3 font-semibold text-principal hover:bg-tinte" aria-label={`${t('copias.descargar')}: ${fechaHora(c.fecha)}`}>{t('copias.descargar')}</a>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  )
}
