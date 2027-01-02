import { Titulo } from '@/componentes/pagina'
import { datosProveedor, impuestosCompra } from '@/modulos/compras/servicio'
import { paraEditar } from '@/modulos/dinero/calculo'
import { hoy, sumarDias } from '@/modulos/dinero/fechas'
import { exigirGastos, exigirId } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { ViajeNuevo } from '../desplazamiento'
import { EditorNuevo, type EstadoEditor } from '../editor'
import { personasDe } from '../preparar'

export const metadata = { title: t('compras.nuevo') }

export default async function NuevoGasto({ params, searchParams }: { params: Promise<{ empresaId: string }>; searchParams: Promise<{ tipo?: string; proveedor?: string }> }) {
  const { empresaId } = await params
  const { tipo, proveedor } = await searchParams
  const { contexto, empresa, todo, usuario } = await exigirGastos(empresaId, 'cambiar'), personas = await personasDe(contexto, empresa.tipo, todo)
  const primera = { id: null, errores: {}, faltas: [], duplicados: [] }
  if (tipo === 'desplazamiento') {
    return (
      <div className="entrada flex flex-col gap-5">
        <Titulo titulo={t('viajes.nuevo')} texto={t('viajes.texto')} ayuda={t('viajes.ayuda')} />
        <ViajeNuevo empresaId={empresaId} hoy={hoy()} inicial={{ empleadoId: null, noDuplicado: false, notas: '', tramos: [] }} primera={primera} personas={personas} nombre={usuario.name} />
      </div>
    )
  }
  const [impuestos, k] = await Promise.all([impuestosCompra(contexto), proveedor ? datosProveedor(contexto, exigirId(proveedor)) : null])
  const tique = tipo === 'tique', dia = hoy(), h = k?.habitual
  const inicial: EstadoEditor = {
    clase: tique ? 'tique' : 'factura', contactoId: k?.id ?? null, numero: '', fecha: dia, vence: tique ? null : sumarDias(dia, k?.dias ?? 0), regimen: k?.regimen ?? 'nacional', conDatos: !tique, retencion: k?.retencion ?? null, cuotaRetencion: '', total: '',
    pagadoMedio: tique ? 'banco' : null, empleadoId: null, tarjetaId: null, pagadoFecha: tique ? dia : null, noDuplicado: false, notas: '',
    lineas: h ? [{ concepto: '', cuenta: h.cuenta, nombreCuenta: h.nombreCuenta, base: '', iva: h.iva, cuota: '', deduciblePct: paraEditar(h.deduciblePct), etiquetas: '' }] : [],
  }
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={t('compras.nuevo')} texto={t('compras.borradorTexto')} ayuda={t('compras.ayuda')} />
      <EditorNuevo origen={[tipo, proveedor].join()} empresaId={empresaId} inicial={inicial} primera={primera} personas={personas} nombreProveedor={k?.nombre ?? ''} impuestos={impuestos} />
    </div>
  )
}
