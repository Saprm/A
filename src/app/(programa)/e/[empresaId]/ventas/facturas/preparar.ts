import type { Contexto } from '@/db/conexion'
import { impuestosDesde } from '@/modulos/contactos/servicio'
import type { ClaseFactura } from '@/modulos/ventas/tipos'
import { zonaCliente } from '@/modulos/paises'
import { listarSeries } from '@/modulos/ventas/servicio'

/** Series e impuestos que ofrece el editor. */
export async function preparar(c: Contexto, clase: ClaseFactura, serieId?: string) {
  const [series, impuestos] = await Promise.all([listarSeries(c), impuestosDesde(c)])
  return {
    series: series.filter((s) => s.clase === clase && (s.activa || s.id === serieId)).map(({ id, nombre, prefijo }) => ({ id, nombre, prefijo })),
    impuestos: impuestos.filter((x) => clase !== 'simplificada' || !(x.exige || x.solo))
      .map(({ clave, clase, nombre, porcentaje, recargo, desde, hasta, exige, solo }) => ({ clave, clase, nombre, porcentaje, recargo, desde, hasta, paraFuera: !!(exige || solo) })),
  }
}

export const paraEditor = (k: { id: string; razonSocial: string; recargo: boolean; pais: string; codigoPostal: string | null }) => ({ id: k.id, nombre: k.razonSocial, recargo: k.recargo, zona: zonaCliente(k.pais, k.codigoPostal) })
