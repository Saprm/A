import { Titulo } from '@/componentes/pagina'
import { Panel } from '@/componentes/ui'
import { impuestosEn } from '@/modulos/contactos/servicio'
import { hoy } from '@/modulos/dinero/fechas'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { FormularioProducto } from '../controles'

export const metadata = { title: t('productos.nuevo') }

export default async function NuevoProducto({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { contexto } = await exigirArea(empresaId, 'productos', 'cambiar')
  const ivas = (await impuestosEn(contexto, hoy())).filter((x) => x.clase === 'iva')
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={t('productos.nuevo')} ayuda={t('productos.ayuda')} />
      <Panel><FormularioProducto empresaId={empresaId} inicial={{ tipo: 'producto', iva: 'iva21' }} ivas={ivas} /></Panel>
    </div>
  )
}
