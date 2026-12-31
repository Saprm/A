import { and, eq, sql } from 'drizzle-orm'
import type { Contexto, Tx } from '@/db/conexion'
import { contactos, empresas, lineasVenta, series, tiposImpuesto } from '@/db/esquema'
import { siguiente } from '@/modulos/contabilidad/servicio'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { t } from '@/textos'
import { calcular } from './calculo'
import type { DatosBorrador } from './esquema'
import type { ClaseSerie, Fiscal, GrupoIva } from './tipos'

// Lo que hacen igual una factura y los documentos que van antes: presupuestos, proformas, pedidos y albaranes

export type Impuesto = typeof tiposImpuesto.$inferSelect
type Linea = Pick<typeof lineasVenta.$inferSelect, 'cantidad' | 'precio' | 'descuento' | 'iva' | 'ivaPct' | 'tipo'>
type Condiciones = { descuento: string; preciosConIva: boolean; retencionPct: string; conRecargo: boolean }

export const impuestosDe = async (tx: Tx, fecha: string) => new Map((await tx.select().from(tiposImpuesto)
  .where(sql`${tiposImpuesto.desde} <= ${fecha} and (${tiposImpuesto.hasta} is null or ${tiposImpuesto.hasta} >= ${fecha})`)).map((x) => [x.clave, x]))

export const opciones = (d: Condiciones) => ({ descuento: d.descuento, preciosConIva: d.preciosConIva, retencionPct: d.retencionPct, recargo: d.conRecargo })
export const conTipos = <L extends Linea>(lineas: L[], impuestos: Map<string, Impuesto>) => lineas.map((l) => ({ ...l, recargoPct: impuestos.get(l.iva)?.recargo ?? '0' }))

export const datosEmpresa = (e: typeof empresas.$inferSelect): Fiscal => ({
  razonSocial: e.razonSocial, nombreComercial: e.nombreComercial, nif: e.nif ?? '', direccion: e.direccion, codigoPostal: e.codigoPostal, municipio: e.municipio, provincia: e.provincia,
  email: e.email, telefono: e.telefono, iban: e.iban, pie: e.pieFactura, color: e.colorFactura, logo: e.logo,
})
export const datosContacto = (x: typeof contactos.$inferSelect): Fiscal => ({
  pais: x.pais, razonSocial: x.razonSocial, nombreComercial: x.nombreComercial, nif: x.nif ?? '', direccion: x.direccion, codigoPostal: x.codigoPostal, municipio: x.municipio, provincia: x.provincia, email: x.email, telefono: x.telefono,
})
/** Fuera de España no siempre hay código postal ni provincia. */
export const completo = (f: Fiscal) => !!(f.nif && f.direccion && f.municipio && ((f.pais && f.pais !== 'ES') || (f.codigoPostal && f.provincia)))

export const desglosar = (r: ReturnType<typeof calcular>, impuestos: Map<string, Impuesto>): GrupoIva[] => r.grupos.map((g) => {
  const x = impuestos.get(g.iva)
  return { iva: g.iva, nombre: x?.nombre ?? g.iva, pct: g.pct, base: String(g.base), cuota: String(g.cuota), mencion: x?.mencion ?? null, ...(x?.calificacion ? { calificacion: x.calificacion } : {}), ...(g.recargo ? { recargoPct: g.recargoPct, recargo: String(g.recargo) } : {}) }
})

export async function exigirSerie(tx: Tx, c: Contexto, id: string, clase: ClaseSerie) {
  const [s] = await tx.select({ clase: series.clase }).from(series).where(and(eq(series.empresaId, c.empresaId), eq(series.id, id)))
  if (s && s.clase !== clase) throw new NoSePuede(t('series.deOtraClase'))
}

export async function llevaRecargo(tx: Tx, c: Contexto, contactoId: string | null) {
  const [k] = contactoId ? await tx.select({ recargo: contactos.recargo }).from(contactos).where(and(eq(contactos.empresaId, c.empresaId), eq(contactos.id, contactoId))) : []
  return k?.recargo ?? false
}

/** Pone a cada línea su IVA y calcula los importes de todo el documento. */
export function valorar(d: Pick<DatosBorrador, 'lineas' | 'descuento' | 'tipoDescuento' | 'preciosConIva' | 'retencion'>, impuestos: Map<string, Impuesto>, conRecargo: boolean) {
  const retencion = d.retencion ? impuestos.get(d.retencion) : undefined
  const tipoDe = (x: Pick<DatosBorrador, 'descuento' | 'tipoDescuento'>) => (Number(x.descuento) ? x.tipoDescuento ?? 'comercial' : null)
  const lineas = d.lineas.map((l) => (l.tipo === 'suplido' ? { ...l, descuento: '0', tipoDescuento: null, ivaPct: '0' } : { ...l, tipoDescuento: tipoDe(l), ivaPct: impuestos.get(l.iva)?.porcentaje ?? '0' }))
  const retencionPct = retencion?.porcentaje ?? '0'
  const r = calcular(conTipos(lineas, impuestos), opciones({ descuento: d.descuento, preciosConIva: d.preciosConIva, retencionPct, conRecargo }))
  return { lineas, importes: r.importes, tipoDescuento: tipoDe(d), retencion: retencion?.clave ?? null, retencionPct, base: r.base, cuotaIva: r.cuotaIva, cuotaRecargo: r.cuotaRecargo, cuotaRetencion: r.cuotaRetencion, suplidos: r.suplidos, total: r.total }
}

/** Desde la pantalla solo se puede conservar un enlace que el documento ya tenía, nunca inventarlo. */
export function conOrigen<L extends { origenId?: string | null }>(lineas: L[], suyas: { origenId: string | null }[], enlazar: boolean) {
  const validos = new Set(suyas.map((x) => x.origenId))
  return lineas.map((l) => ({ ...l, origenId: l.origenId && (enlazar || validos.has(l.origenId)) ? l.origenId : null }))
}

/** Siguiente número de la serie en el año de la fecha: F26-0001. */
export async function numerar(tx: Tx, c: Contexto, serie: { id: string; prefijo: string }, fecha: string) {
  const anio = Number(fecha.slice(0, 4))
  const numero = await siguiente(tx, c.empresaId, `serie:${serie.id}`, anio)
  return { anio, numero, codigo: `${serie.prefijo}${String(anio).slice(2)}-${String(numero).padStart(4, '0')}` }
}
