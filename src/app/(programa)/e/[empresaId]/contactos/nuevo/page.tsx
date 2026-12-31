import { Titulo } from '@/componentes/pagina'
import { Panel } from '@/componentes/ui'
import { listarCampos } from '@/modulos/contactos/ficha'
import { impuestosEn } from '@/modulos/contactos/servicio'
import { hoy } from '@/modulos/dinero/fechas'
import { listarTarifas } from '@/modulos/tarifas/servicio'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { FormularioContacto } from '../controles'

export const metadata = { title: t('contactos.nuevo') }

export default async function NuevoContacto({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { contexto } = await exigirArea(empresaId, 'ventas', 'cambiar')
  const retenciones = (await impuestosEn(contexto, hoy())).filter((x) => x.clase === 'retencion')
  const [tarifas, propios] = await Promise.all([listarTarifas(contexto), listarCampos(contexto)])
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={t('contactos.nuevo')} ayuda={t('contactos.ayuda')} />
      <Panel><FormularioContacto empresaId={empresaId} inicial={{ esCliente: 'on', tipo: 'empresa', diasVencimiento: '0' }} retenciones={retenciones} tarifas={tarifas} propios={propios} /></Panel>
    </div>
  )
}
