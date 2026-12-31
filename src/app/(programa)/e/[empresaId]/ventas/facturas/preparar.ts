import type { Contexto } from '@/db/conexion'
import { impuestosDesde } from '@/modulos/contactos/servicio'
import { listarSeries } from '@/modulos/ventas/servicio'

/** Series e impuestos que ofrece el editor. */
export async function preparar(c: Contexto, serieId?: string) {
  const [series, impuestos] = await Promise.all([listarSeries(c), impuestosDesde(c)])
  return {
    series: series.filter((s) => s.activa || s.id === serieId).map(({ id, nombre, prefijo }) => ({ id, nombre, prefijo })),
    impuestos: impuestos.map(({ clave, clase, nombre, porcentaje, mencion, desde, hasta }) => ({ clave, clase, nombre, porcentaje, mencion, desde, hasta })),
  }
}
