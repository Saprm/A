import { Dato } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import Link from '@/componentes/enlace'
import { Aviso, estiloBoton, Panel } from '@/componentes/ui'
import { inicioCompleta } from '@/modulos/contabilidad/modo'
import { fecha } from '@/modulos/dinero/fechas'
import { listarCuentas } from '@/modulos/contabilidad/servicio'
import { exigirAjustes } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { FormularioPlan, PasarASimplificada } from './formulario'

export const metadata = { title: t('ajustes.contabilidad') }

export default async function AjustesContabilidad({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { empresa: e, contexto } = await exigirAjustes(empresaId)
  const enUso = (await listarCuentas(contexto, {})).length > 0
  const simple = e.modo === 'simplificada', desde = fecha(inicioCompleta())
  return (
    <>
      <Titulo titulo={t('ajustes.contabilidad')} texto={t('ajustesContabilidad.texto')} ayuda={t('ajustesContabilidad.ayuda')} />
      {e.tipo === 'autonomo' && <Panel className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-1 basis-72"><h2 className="text-lg font-semibold">{t('modo.titulo')}: {t(`modo.${e.modo}`).toLowerCase()}</h2><p className="mt-1 text-suave">{t(`modo.${e.modo}Texto`)}{simple && ` ${t('modo.pasarCompletaTexto', { fecha: desde })}`}</p></div>
        {simple ? <Link href={`/e/${empresaId}/contabilidad/saldos`} className={estiloBoton()}>{t('modo.pasarCompleta')}</Link> : <PasarASimplificada empresaId={empresaId} />}
      </Panel>}
      <Panel>{enUso
        ? <><Aviso tono="aviso" className="mb-4">{t('ajustesContabilidad.fijo')}</Aviso><dl className="grid gap-4 sm:grid-cols-2"><Dato nombre={t('ajustesContabilidad.plan')}>{t(`cuentas.${e.plan}`)}</Dato><Dato nombre={t('ajustesContabilidad.longitud')}>{e.longitudCuenta}</Dato></dl></>
        : <FormularioPlan empresaId={empresaId} inicial={{ plan: e.plan, longitudCuenta: String(e.longitudCuenta) }} />}</Panel>
    </>
  )
}
