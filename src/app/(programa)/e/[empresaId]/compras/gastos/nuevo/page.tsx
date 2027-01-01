import { Titulo } from '@/componentes/pagina'
import { datosProveedor, impuestosCompra } from '@/modulos/compras/servicio'
import { paraEditar } from '@/modulos/dinero/calculo'
import { hoy, sumarDias } from '@/modulos/dinero/fechas'
import { exigirGastos, exigirId } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { EditorNuevo, type EstadoEditor } from '../editor'

export const metadata = { title: t('compras.nuevo') }

export default async function NuevoGasto({ params, searchParams }: { params: Promise<{ empresaId: string }>; searchParams: Promise<{ tipo?: string; proveedor?: string }> }) {
  const { empresaId } = await params
  const { tipo, proveedor } = await searchParams
  const { contexto } = await exigirGastos(empresaId, 'cambiar')
  const [impuestos, k] = await Promise.all([impuestosCompra(contexto), proveedor ? datosProveedor(contexto, exigirId(proveedor)) : null])
  const tique = tipo === 'tique', dia = hoy(), h = k?.habitual
  const inicial: EstadoEditor = {
    clase: tique ? 'tique' : 'factura', contactoId: k?.id ?? null, numero: '', fecha: dia, vence: tique ? null : sumarDias(dia, k?.dias ?? 0), regimen: k?.regimen ?? 'nacional', conDatos: !tique, retencion: k?.retencion ?? null, cuotaRetencion: '', total: '',
    pagadoMedio: tique ? 'banco' : null, pagadoFecha: tique ? dia : null, noDuplicado: false, notas: '',
    lineas: h ? [{ concepto: '', cuenta: h.cuenta, nombreCuenta: h.nombreCuenta, base: '', iva: h.iva, cuota: '', deduciblePct: paraEditar(h.deduciblePct), etiquetas: '' }] : [],
  }
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={t('compras.nuevo')} texto={t('compras.borradorTexto')} ayuda={t('compras.ayuda')} />
      <EditorNuevo origen={[tipo, proveedor].join()} empresaId={empresaId} inicial={inicial} primera={{ id: null, errores: {}, faltas: [], duplicados: [] }} nombreProveedor={k?.nombre ?? ''} impuestos={impuestos} />
    </div>
  )
}
