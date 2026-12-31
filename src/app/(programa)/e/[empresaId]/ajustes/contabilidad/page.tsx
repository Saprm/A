import { Dato } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { Aviso, Panel } from '@/componentes/ui'
import { listarCuentas } from '@/modulos/contabilidad/servicio'
import { exigirAjustes } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { FormularioPlan } from './formulario'

export const metadata = { title: t('ajustes.contabilidad') }

export default async function AjustesContabilidad({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { empresa: e, contexto } = await exigirAjustes(empresaId)
  const enUso = (await listarCuentas(contexto, {})).length > 0
  return (
    <>
      <Titulo titulo={t('ajustes.contabilidad')} texto={t('ajustesContabilidad.texto')} ayuda={t('ajustesContabilidad.ayuda')} />
      <Panel>{enUso
        ? <><Aviso tono="aviso" className="mb-4">{t('ajustesContabilidad.fijo')}</Aviso><dl className="grid gap-4 sm:grid-cols-2"><Dato nombre={t('ajustesContabilidad.plan')}>{t(`cuentas.${e.plan}`)}</Dato><Dato nombre={t('ajustesContabilidad.longitud')}>{e.longitudCuenta}</Dato></dl></>
        : <FormularioPlan empresaId={empresaId} inicial={{ plan: e.plan, longitudCuenta: String(e.longitudCuenta) }} />}</Panel>
    </>
  )
}
