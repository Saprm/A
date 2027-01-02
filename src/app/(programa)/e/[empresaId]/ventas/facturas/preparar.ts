import type { Contexto } from '@/db/conexion'
import { impuestosDesde } from '@/modulos/contactos/servicio'
import type { Reparto } from '@/modulos/etiquetas/tipos'
import { paraEditar } from '@/modulos/dinero/calculo'
import type { ClaseSerie, TipoDescuento, TipoLinea } from '@/modulos/ventas/tipos'
import type { EntradaEditor } from './editor'
import { zonaCliente } from '@/modulos/paises'
import { listarSeries } from '@/modulos/ventas/servicio'

/** Series e impuestos que ofrece el editor. */
export async function preparar(c: Contexto, clase: ClaseSerie, serieId?: string) {
  const [series, impuestos] = await Promise.all([listarSeries(c), impuestosDesde(c)])
  return {
    series: series.filter((s) => s.clase === clase && (s.activa || s.id === serieId)).map(({ id, nombre, prefijo }) => ({ id, nombre, prefijo })),
    impuestos: impuestos.filter((x) => clase !== 'simplificada' || !(x.exige || x.solo))
      .map(({ clave, clase, nombre, porcentaje, recargo, desde, hasta, exige, solo }) => ({ clave, clase, nombre, porcentaje, recargo, desde, hasta, paraFuera: !!(exige || solo) })),
  }
}

export const paraEditor = (k: { id: string; razonSocial: string; recargo: boolean; pais: string; codigoPostal: string | null; tarifa?: string | null; direcciones?: { id: string; nombre: string }[] }) => ({ id: k.id, nombre: k.razonSocial, recargo: k.recargo, zona: zonaCliente(k.pais, k.codigoPostal), tarifa: k.tarifa, direcciones: k.direcciones })

type Guardada = { productoId: string | null; tipo: TipoLinea; concepto: string; cantidad: string; precio: string; descuento: string; tipoDescuento: TipoDescuento | null; iva: string; origenId?: string | null; reparto?: Reparto }
/** Un documento guardado, con sus cifras como se escriben. */
export const aEditar = (d: Omit<EntradaEditor, 'lineas' | 'notas'> & { notas: string | null; lineas: Guardada[] }): EntradaEditor => ({
  contactoId: d.contactoId, serieId: d.serieId, fecha: d.fecha, fechaOperacion: d.fechaOperacion, fechaLimite: d.fechaLimite, cadaMeses: d.cadaMeses, avisoDias: d.avisoDias, direccionId: d.direccionId, descuento: Number(d.descuento) ? paraEditar(d.descuento) : '', tipoDescuento: d.tipoDescuento, preciosConIva: d.preciosConIva,
  retencion: d.retencion, formaPago: d.formaPago, plazos: d.plazos.map((p) => ({ ...p, pct: paraEditar(p.pct) })), notas: d.notas ?? '',
  lineas: d.lineas.map((l) => ({ productoId: l.productoId, tipo: l.tipo, concepto: l.concepto, cantidad: paraEditar(l.cantidad), precio: paraEditar(l.precio, 2), descuento: Number(l.descuento) ? paraEditar(l.descuento) : '', tipoDescuento: l.tipoDescuento, iva: l.iva, ...(l.origenId ? { origenId: l.origenId } : {}), ...(l.reparto?.length ? { reparto: l.reparto } : {}) })),
})
