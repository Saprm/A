import { Titulo } from '@/componentes/pagina'
import { hoy } from '@/modulos/dinero/fechas'
import { cuentasDePrestamo } from '@/modulos/prestamos/servicio'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { FormularioPrestamo } from '../formulario'

export const metadata = { title: t('prestamos.nuevo') }

export default async function NuevoPrestamo({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params, { contexto } = await exigirArea(empresaId, 'contabilidad', 'cambiar')
  return <><Titulo titulo={t('prestamos.nuevo')} texto={t('prestamos.nuevoTexto')} ayuda={t('prestamos.ayuda')} /><FormularioPrestamo empresaId={empresaId} hoy={hoy()} cuentas={await cuentasDePrestamo(contexto)} /></>
}
