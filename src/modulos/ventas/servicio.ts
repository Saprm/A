import { and, asc, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm'
import type { Contexto, Tx } from '@/db/conexion'
import { cobros, contactos, documentosVenta, empresas, lineasVenta, series, tiposImpuesto, vencimientos } from '@/db/esquema'
import { asientoCobro, asientoFactura, RAIZ, raizMedio, raizMotivo } from '@/modulos/contabilidad/calculo'
import { crearAsiento, cuentaDeCliente, cuentaGeneral, cuentaRecargo, siguiente } from '@/modulos/contabilidad/servicio'
import { aCentimos, aEuros, D, euros, numero, sumar } from '@/modulos/dinero/calculo'
import { fecha as verFecha, hoy, inicioMes, mesAnterior } from '@/modulos/dinero/fechas'
import { registrarAlta } from '@/modulos/facturacion/servicio'
import { esUE, fueraDeLaUE } from '@/modulos/paises'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conPermiso } from '@/modulos/permisos/servicio'
import { t } from '@/textos'
import { calcular, calcularVencimientos, pendientes } from './calculo'
import { limiteTique, textoFalta, type Falta } from './faltas'
import type { DatosBorrador } from './esquema'
import { MOTIVOS_DESCUENTO, type ClaseFactura, type Fiscal, type GrupoIva, type MedioCobro, type Motivo, type Situacion } from './tipos'

export const POR_PAGINA = 25

type Documento = typeof documentosVenta.$inferSelect
type Linea = typeof lineasVenta.$inferSelect
type Impuesto = typeof tiposImpuesto.$inferSelect

const impuestosDe = async (tx: Tx, fecha: string) => new Map((await tx.select().from(tiposImpuesto)
  .where(sql`${tiposImpuesto.desde} <= ${fecha} and (${tiposImpuesto.hasta} is null or ${tiposImpuesto.hasta} >= ${fecha})`)).map((x) => [x.clave, x]))

/** Una rectificativa lleva los tipos que había al hacer la operación, no los de hoy. */
async function fechaImpuestos(tx: Tx, d: { fecha: string; rectificaId: string | null }) {
  if (!d.rectificaId) return d.fecha
  const [o] = await tx.select({ fecha: documentosVenta.fecha }).from(documentosVenta).where(eq(documentosVenta.id, d.rectificaId))
  return o!.fecha
}

const opciones = (d: Pick<Documento, 'descuento' | 'preciosConIva' | 'retencionPct' | 'conRecargo'>) => ({ descuento: d.descuento, preciosConIva: d.preciosConIva, retencionPct: d.retencionPct, recargo: d.conRecargo })
const conTipos = (lineas: Linea[], impuestos: Map<string, Impuesto>) => lineas.map((l) => ({ ...l, recargoPct: impuestos.get(l.iva)?.recargo ?? '0' }))

async function bloquear(tx: Tx, c: Contexto, id: string) {
  const [d] = await tx.select().from(documentosVenta).where(and(eq(documentosVenta.empresaId, c.empresaId), eq(documentosVenta.id, id))).for('update')
  if (!d || d.eliminadoEn) throw new NoSePuede(t('ventas.noExiste'))
  return d
}

/** Crea o cambia un borrador, con sus importes calculados aquí. */
export const guardarBorrador = (c: Contexto, id: string | null, entrada: DatosBorrador) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  const antes = id ? await bloquear(tx, c, id) : null
  if (antes && antes.estado !== 'borrador') throw new NoSePuede(t('ventas.yaEmitida'))
  const clase = antes?.clase ?? entrada.clase
  // En una rectificativa, el cliente y las condiciones son los de la factura que corrige
  const d = antes?.clase === 'rectificativa' ? { ...entrada, contactoId: antes.contactoId, preciosConIva: antes.preciosConIva, retencion: antes.retencion, descuento: antes.descuento, tipoDescuento: antes.tipoDescuento, plazos: antes.plazos }
    : clase === 'simplificada' ? { ...entrada, retencion: null } : entrada
  const [serie] = await tx.select({ clase: series.clase }).from(series).where(and(eq(series.empresaId, c.empresaId), eq(series.id, d.serieId)))
  if (serie && serie.clase !== clase) throw new NoSePuede(t('series.deOtraClase'))
  const [contacto] = d.contactoId && !antes?.rectificaId ? await tx.select({ recargo: contactos.recargo }).from(contactos).where(and(eq(contactos.empresaId, c.empresaId), eq(contactos.id, d.contactoId))) : []
  const conRecargo = antes?.rectificaId ? antes.conRecargo : contacto?.recargo ?? false
  const impuestos = await impuestosDe(tx, await fechaImpuestos(tx, { fecha: d.fecha, rectificaId: antes?.rectificaId ?? null }))
  const retencion = d.retencion ? impuestos.get(d.retencion) : undefined
  const tipoDe = (x: Pick<DatosBorrador, 'descuento' | 'tipoDescuento'>) => (Number(x.descuento) ? x.tipoDescuento ?? 'comercial' : null)
  const lineas = d.lineas.map((l) => ({ ...l, tipoDescuento: tipoDe(l), ivaPct: impuestos.get(l.iva)?.porcentaje ?? '0', recargoPct: impuestos.get(l.iva)?.recargo ?? '0' }))
  const { lineas: _, clase: __, ...campos } = d
  void _; void __
  const retencionPct = retencion?.porcentaje ?? '0'
  const r = calcular(lineas, { ...d, retencionPct, recargo: conRecargo })
  const valores = { ...campos, conRecargo, cuotaRecargo: r.cuotaRecargo, tipoDescuento: tipoDe(d), retencion: retencion?.clave ?? null, retencionPct, base: r.base, cuotaIva: r.cuotaIva, cuotaRetencion: r.cuotaRetencion, total: r.total, actualizadoEn: new Date() }
  const [doc] = id
    ? await tx.update(documentosVenta).set(valores).where(eq(documentosVenta.id, id)).returning({ id: documentosVenta.id })
    : await tx.insert(documentosVenta).values({ empresaId: c.empresaId, clase, ...valores }).returning({ id: documentosVenta.id })
  // Se cambian las líneas en su sitio: así el historial solo recoge lo que de verdad ha cambiado
  const suyas = id ? await tx.select({ id: lineasVenta.id }).from(lineasVenta).where(eq(lineasVenta.documentoId, id)).orderBy(asc(lineasVenta.orden)) : []
  const nuevas = lineas.map((l, orden) => ({ ...l, orden, importe: r.importes[orden]!, empresaId: c.empresaId, documentoId: doc!.id }))
  for (const [i, l] of nuevas.slice(0, suyas.length).entries()) await tx.update(lineasVenta).set(l).where(eq(lineasVenta.id, suyas[i]!.id))
  if (nuevas.length > suyas.length) await tx.insert(lineasVenta).values(nuevas.slice(suyas.length))
  if (suyas.length > nuevas.length) await tx.delete(lineasVenta).where(inArray(lineasVenta.id, suyas.slice(nuevas.length).map((x) => x.id)))
  return doc!.id
})

export const papeleraFactura = (c: Contexto, id: string, dentro: boolean) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  const r = await tx.update(documentosVenta).set({ eliminadoEn: dentro ? new Date() : null, actualizadoEn: new Date() })
    .where(and(eq(documentosVenta.empresaId, c.empresaId), eq(documentosVenta.id, id), eq(documentosVenta.estado, 'borrador'))).returning({ id: documentosVenta.id })
  if (!r.length) throw new NoSePuede(t('ventas.yaEmitida'))
})

export const listarPapelera = (c: Contexto) => conPermiso(c, 'ventas', 'ver', (tx) =>
  tx.select({ id: documentosVenta.id, fecha: documentosVenta.fecha, total: documentosVenta.total, cliente: contactos.razonSocial }).from(documentosVenta)
    .leftJoin(contactos, eq(contactos.id, documentosVenta.contactoId)).where(and(eq(documentosVenta.empresaId, c.empresaId), isNotNull(documentosVenta.eliminadoEn))).orderBy(desc(documentosVenta.eliminadoEn)).limit(100))

export const duplicarFactura = (c: Contexto, id: string) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  const [d] = await tx.select().from(documentosVenta).where(and(eq(documentosVenta.empresaId, c.empresaId), eq(documentosVenta.id, id)))
  if (!d || d.clase === 'rectificativa') throw new NoSePuede(t('ventas.noExiste'))
  const { contactoId, serieId, descuento, tipoDescuento, preciosConIva, retencion, formaPago, plazos, notas } = d
  const lineas = await tx.select().from(lineasVenta).where(eq(lineasVenta.documentoId, id)).orderBy(asc(lineasVenta.orden))
  return { clase: d.clase, contactoId, serieId, fecha: hoy(), fechaOperacion: null, descuento, tipoDescuento, preciosConIva, retencion, formaPago, plazos, notas: notas ?? '', lineas: lineas.map(({ productoId, tipo, concepto, cantidad, precio, descuento, tipoDescuento, iva }) => ({ productoId, tipo, concepto, cantidad, precio, descuento, tipoDescuento, iva })) }
})

const datosEmpresa = (e: typeof empresas.$inferSelect): Fiscal => ({
  razonSocial: e.razonSocial, nombreComercial: e.nombreComercial, nif: e.nif ?? '', direccion: e.direccion, codigoPostal: e.codigoPostal, municipio: e.municipio, provincia: e.provincia,
  email: e.email, telefono: e.telefono, iban: e.iban, pie: e.pieFactura, color: e.colorFactura, logo: e.logo,
})
const datosContacto = (x: typeof contactos.$inferSelect): Fiscal => ({
  pais: x.pais, razonSocial: x.razonSocial, nombreComercial: x.nombreComercial, nif: x.nif ?? '', direccion: x.direccion, codigoPostal: x.codigoPostal, municipio: x.municipio, provincia: x.provincia, email: x.email, telefono: x.telefono,
})
/** Fuera de España no siempre hay código postal ni provincia. */
const completo = (f: Fiscal) => !!(f.nif && f.direccion && f.municipio && ((f.pais && f.pais !== 'ES') || (f.codigoPostal && f.provincia)))

const bases = (grupos: { iva: string; base: bigint | string }[]) => { const m = new Map<string, bigint>(); for (const g of grupos) m.set(g.iva, (m.get(g.iva) ?? 0n) + BigInt(g.base)); return m }

async function reunir(tx: Tx, c: Contexto, d: Documento) {
  const lineas = await tx.select().from(lineasVenta).where(eq(lineasVenta.documentoId, d.id)).orderBy(asc(lineasVenta.orden))
  const [empresa] = await tx.select().from(empresas).where(eq(empresas.id, c.empresaId))
  const [contacto] = d.contactoId ? await tx.select().from(contactos).where(and(eq(contactos.empresaId, c.empresaId), eq(contactos.id, d.contactoId))) : []
  const [serie] = await tx.select().from(series).where(eq(series.id, d.serieId))
  const [original] = d.rectificaId ? await tx.select().from(documentosVenta).where(eq(documentosVenta.id, d.rectificaId)) : []
  // Lo que queda facturado de cada IVA, contando las demás rectificativas ya emitidas
  const otras = original ? await tx.select({ desglose: documentosVenta.desglose }).from(documentosVenta).where(and(eq(documentosVenta.rectificaId, original.id), eq(documentosVenta.estado, 'emitida'))) : []
  const quedan = original ? bases([original, ...otras].flatMap((x) => x.desglose!)) : null
  return { lineas, empresa: empresa!, contacto: contacto ?? null, serie: serie!, original: original ?? null, quedan }
}

function queFalta(d: Documento, r: Awaited<ReturnType<typeof reunir>>, impuestos: Map<string, Impuesto>, dia = hoy()): Falta[] {
  const f: Falta[] = []
  const k = r.contacto, rectifica = d.clase === 'rectificativa'
  if (d.clase === 'factura') {
    if (!k) f.push('cliente')
    else if (!completo(datosContacto(k))) f.push('clienteDatos')
  }
  if (!completo(datosEmpresa(r.empresa))) f.push('empresaDatos')
  if (!r.lineas.length) f.push('lineas')
  else {
    if (r.lineas.some((l) => !l.concepto)) f.push('conceptos')
    if (rectifica ? d.total === 0n : d.total <= 0n) f.push(rectifica ? 'totalCero' : 'total')
    const usados = r.lineas.flatMap((l) => { const x = impuestos.get(l.iva); return x ? [{ l, x }] : [] })
    if (d.clase === 'factura' && k) {
      if (usados.some(({ x }) => x.exige === 'nif_iva') && !(k.pais !== 'ES' && esUE(k.pais) && k.nif && k.tipo !== 'particular')) f.push('nifIva')
      if (usados.some(({ x }) => x.exige === 'fuera_ue') && !fueraDeLaUE(k.pais, k.codigoPostal)) f.push('fueraUe')
      if (usados.some(({ l, x }) => x.solo === 'producto' && l.tipo !== 'producto')) f.push('soloProductos')
      if (usados.some(({ l, x }) => x.solo === 'servicio' && l.tipo !== 'servicio')) f.push('soloServicios')
    }
    if (d.clase === 'simplificada') {
      if (usados.some(({ x }) => x.exige || x.solo)) f.push('ivaTique')
      if (d.total > limiteTique(r.empresa.tiqueAmplio)) f.push('limiteTique')
    }
    // No se puede devolver más de lo que se facturó con cada IVA
    if (r.quedan) for (const [iva, base] of bases(calcular(conTipos(r.lineas, impuestos), opciones(d)).grupos)) if (base < 0n && (r.quedan.get(iva) ?? 0n) + base < 0n) { f.push('rectificaDemasiado'); break }
    if (r.lineas.some((l) => !impuestos.has(l.iva)) || (d.retencion && !impuestos.has(d.retencion))) f.push('impuesto')
  }
  if (d.fecha > dia) f.push('fechaFutura')
  if (r.original && d.fecha < r.original.fecha) f.push('rectificaFecha')
  // Cuatro años: artículo 15.3 del RD 1619/2012
  if (r.original && d.fecha > `${Number(r.original.fecha.slice(0, 4)) + 4}${r.original.fecha.slice(4)}`) f.push('rectificaTarde')
  if (r.serie.ultimaFecha && d.fecha < r.serie.ultimaFecha) f.push('fechaAnterior')
  if (d.fechaOperacion && d.fechaOperacion > d.fecha) f.push('fechaOperacion')
  return f
}

const claveFactura = (d: Documento, original: Documento | null) => {
  if (d.clase === 'factura') return 'F1'
  if (d.clase === 'simplificada') return 'F2'
  if (original!.clase === 'simplificada') return 'R5'
  // R1: artículo 80 Uno, Dos y Seis de la Ley 37/1992 y errores fundados en derecho. R4: el resto
  return d.motivo === 'error' || d.motivo === 'datos' ? 'R4' : 'R1'
}

/**
 * Emite un borrador: número, copia fija de los datos, vencimientos, asiento y registro encadenado.
 * O se guarda todo, o nada. Después la base de datos impide cualquier cambio.
 */
export const emitirFactura = (c: Contexto, id: string) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  const d = await bloquear(tx, c, id)
  if (d.estado !== 'borrador') throw new NoSePuede(t('ventas.yaEmitida'))
  // Dos rectificativas a la vez de la misma factura podrían devolver de más: la segunda espera
  if (d.rectificaId) await bloquear(tx, c, d.rectificaId)
  // Quien emita a la vez en la misma serie espera aquí hasta que esta termine
  await tx.select({ id: series.id }).from(series).where(eq(series.id, d.serieId)).for('update')
  if (d.contactoId) await tx.select({ id: contactos.id }).from(contactos).where(eq(contactos.id, d.contactoId)).for('update')
  const r = await reunir(tx, c, d)
  const impuestos = await impuestosDe(tx, r.original?.fecha ?? d.fecha)
  const [falta] = queFalta(d, r, impuestos)
  if (falta) throw new NoSePuede(textoFalta(falta, r))

  const anio = Number(d.fecha.slice(0, 4))
  const numero = await siguiente(tx, c.empresaId, `serie:${d.serieId}`, anio)
  const codigo = `${r.serie.prefijo}${String(anio).slice(2)}-${String(numero).padStart(4, '0')}`
  const calculo = calcular(conTipos(r.lineas, impuestos), opciones(d))
  const desglose = desglosar(calculo, impuestos)
  // Una rectificativa va a nombre de quien figura en la original, aunque su ficha haya cambiado
  const emisor = datosEmpresa(r.empresa), cliente = r.original ? r.original.cliente : r.contacto && datosContacto(r.contacto)

  // La que resta no tiene vencimientos: reduce los de la original
  if (calculo.total > 0n) await tx.insert(vencimientos).values(calcularVencimientos(d.fecha, calculo.total, d.plazos).map((v, orden) => ({ ...v, orden, empresaId: c.empresaId, documentoId: id })))
  const general = (raiz: string) => cuentaGeneral(tx, r.empresa, raiz)
  const raiz = d.motivo && raizMotivo(d.motivo)
  const apuntes = asientoFactura(calculo, {
    cliente: await cuentaDeVenta(tx, r.empresa, r.contacto), retenciones: await general(RAIZ.retenciones), ventas: await general(raiz ?? RAIZ.ventas), servicios: await general(raiz ?? RAIZ.servicios), iva: await general(RAIZ.iva),
    ...(calculo.cuotaRecargo ? { recargo: await cuentaRecargo(tx, r.empresa) } : {}),
  })
  const quien = cliente?.razonSocial ?? t('ventas.sinIdentificar')
  const asientoId = await crearAsiento(tx, c.empresaId, { fecha: d.fecha, tipo: r.original ? 'rectificativa' : 'factura_emitida', concepto: r.original ? t('asientos.conceptoRectificativa', { codigo, original: r.original.codigo!, cliente: quien }) : `${codigo} · ${quien}`, documentoId: id, apuntes })
  const tipoFactura = claveFactura(d, r.original)
  await registrarAlta(tx, c.empresaId, { id, codigo, fecha: d.fecha, fechaOperacion: d.fechaOperacion, tipoFactura, original: r.original && { codigo: r.original.codigo!, fecha: r.original.fecha, nif: r.original.emisor!.nif }, base: calculo.base, cuotaIva: calculo.cuotaIva + calculo.cuotaRecargo, desglose, emisor, cliente, descripcion: r.lineas.map((l) => l.concepto).join('; ') })
  await tx.update(series).set({ ultimaFecha: d.fecha }).where(eq(series.id, d.serieId))
  await tx.update(documentosVenta).set({ estado: 'emitida', tipoFactura, anio, numero, codigo, desglose, emisor, cliente, asientoId, emitidaEn: new Date(), actualizadoEn: new Date() }).where(eq(documentosVenta.id, id))
  return { codigo }
})

const desglosar = (r: ReturnType<typeof calcular>, impuestos: Map<string, Impuesto>): GrupoIva[] => r.grupos.map((g) => {
  const x = impuestos.get(g.iva)
  return { iva: g.iva, nombre: x?.nombre ?? g.iva, pct: g.pct, base: String(g.base), cuota: String(g.cuota), mencion: x?.mencion ?? null, ...(x?.calificacion ? { calificacion: x.calificacion } : {}), ...(g.recargo ? { recargoPct: g.recargoPct, recargo: String(g.recargo) } : {}) }
})

/** La subcuenta del cliente. Un tique sin cliente va a la general de clientes. */
const cuentaDeVenta = (tx: Tx, e: typeof empresas.$inferSelect, k: typeof contactos.$inferSelect | null) => (k ? cuentaDeCliente(tx, e, k) : cuentaGeneral(tx, e, RAIZ.clientes))

/**
 * Prepara la factura que corrige a otra. Sale con todo en negativo, para dejar solo lo que se devuelve,
 * o con el descuento ya calculado. La original no se toca.
 */
export const crearRectificativa = (c: Contexto, id: string, d: { motivo: Motivo; porcentaje: string | null }) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  const o = await bloquear(tx, c, id)
  if (o.estado !== 'emitida' || o.clase === 'rectificativa') throw new NoSePuede(t('rectificar.soloEmitidas'))
  const [serie] = await tx.select({ id: series.id }).from(series).where(and(eq(series.empresaId, c.empresaId), eq(series.clase, 'rectificativa'), eq(series.predeterminada, true)))
  const impuestos = await impuestosDe(tx, o.fecha)
  const esDescuento = MOTIVOS_DESCUENTO.includes(d.motivo)
  const suyas = await tx.select().from(lineasVenta).where(eq(lineasVenta.documentoId, id)).orderBy(asc(lineasVenta.orden))
  const negativo = (v: string) => new D(v).neg().toString()
  let lineas
  if (!esDescuento) lineas = suyas.map(({ productoId, tipo, concepto, cantidad, precio, descuento, tipoDescuento, iva, ivaPct }) => ({ productoId, tipo, concepto, cantidad: negativo(cantidad), precio, descuento, tipoDescuento, iva, ivaPct }))
  else {
    // Una línea por cada IVA, separando productos y servicios por si llevan recargo
    lineas = calcular(conTipos(suyas, impuestos), opciones(o)).grupos.flatMap((g) => (['producto', 'servicio'] as const).flatMap((tipo) => {
      const parte = g.ingresos[tipo] + (o.preciosConIva && g.base ? aCentimos(aEuros(g.cuota).times(g.ingresos[tipo].toString()).div(g.base.toString())) : 0n)
      const importe = aCentimos(aEuros(parte).times(d.porcentaje!).div(100))
      return importe === 0n ? [] : [{ productoId: null, tipo, concepto: t('rectificar.lineaDescuento', { descuento: t(`motivos.${d.motivo}`), pct: numero(d.porcentaje!), codigo: o.codigo! }), cantidad: '-1', precio: aEuros(importe).toString(), descuento: '0', tipoDescuento: null, iva: g.iva, ivaPct: g.pct }]
    }))
  }
  const cabecera = { descuento: esDescuento ? '0' : o.descuento, tipoDescuento: esDescuento ? null : o.tipoDescuento, preciosConIva: o.preciosConIva, retencion: o.retencion, retencionPct: o.retencionPct, conRecargo: o.conRecargo }
  const r = calcular(conTipos(lineas as Linea[], impuestos), opciones(cabecera))
  const dia = hoy()
  const [doc] = await tx.insert(documentosVenta).values({
    empresaId: c.empresaId, clase: 'rectificativa', rectificaId: id, motivo: d.motivo, serieId: serie!.id, fecha: dia < o.fecha ? o.fecha : dia, contactoId: o.contactoId, formaPago: o.formaPago, ...cabecera,
    base: r.base, cuotaIva: r.cuotaIva, cuotaRecargo: r.cuotaRecargo, cuotaRetencion: r.cuotaRetencion, total: r.total,
  }).returning({ id: documentosVenta.id })
  if (lineas.length) await tx.insert(lineasVenta).values(lineas.map((l, orden) => ({ ...l, orden, importe: r.importes[orden]!, empresaId: c.empresaId, documentoId: doc!.id })))
  return doc!.id
})

export type Factura = NonNullable<Awaited<ReturnType<typeof obtenerFactura>>>

export const obtenerFactura = (c: Contexto, id: string) => conPermiso(c, 'ventas', 'ver', async (tx) => {
  const [d] = await tx.select().from(documentosVenta).where(and(eq(documentosVenta.empresaId, c.empresaId), eq(documentosVenta.id, id)))
  if (!d) return null
  const r = await reunir(tx, c, d)
  const impuestos = await impuestosDe(tx, r.original?.fecha ?? d.fecha)
  const rectificativas = await tx.select({ id: documentosVenta.id, estado: documentosVenta.estado, codigo: documentosVenta.codigo, fecha: documentosVenta.fecha, total: documentosVenta.total, motivo: documentosVenta.motivo }).from(documentosVenta)
    .where(and(eq(documentosVenta.empresaId, c.empresaId), eq(documentosVenta.rectificaId, id), isNull(documentosVenta.eliminadoEn))).orderBy(asc(documentosVenta.creadoEn))
  const hechas = rectificativas.filter((x) => x.estado === 'emitida')
  const rectificado = sumar(hechas.map((x) => x.total)), rebaja = -sumar(hechas.map((x) => x.total).filter((x) => x < 0n))
  const listaCobros = await tx.select().from(cobros).where(eq(cobros.documentoId, id)).orderBy(asc(cobros.fecha), asc(cobros.creadoEn))
  const cobrado = sumar(listaCobros.filter((x) => !x.anuladoEn).map((x) => x.importe))
  const guardados = d.estado === 'emitida'
    ? await tx.select({ fecha: vencimientos.fecha, importe: vencimientos.importe, propio: sql<boolean>`${vencimientos.documentoId} = ${id}` }).from(vencimientos).where(inArray(vencimientos.documentoId, [id, ...hechas.map((x) => x.id)])).orderBy(asc(vencimientos.fecha), asc(vencimientos.orden))
    : d.total > 0n ? calcularVencimientos(d.fecha, d.total, d.plazos).map((v) => ({ ...v, propio: true })) : []
  const plazos = pendientes(guardados, d.clase === 'rectificativa' ? 0n : cobrado + rebaja)
  const desglose = d.desglose ?? desglosar(calcular(conTipos(r.lineas, impuestos), opciones(d)), impuestos)
  const original = r.original && { id: r.original.id, codigo: r.original.codigo!, fecha: r.original.fecha, clase: r.original.clase }
  return {
    ...d, desglose, lineas: r.lineas as Linea[], serie: r.serie, contacto: r.contacto, emisor: d.emisor ?? datosEmpresa(r.empresa), empresa: { tiqueAmplio: r.empresa.tiqueAmplio },
    cliente: d.estado === 'emitida' ? d.cliente : r.original ? r.original.cliente : r.contacto && datosContacto(r.contacto), original, rectificativas, rectificado,
    cobros: listaCobros, cobrado, pendiente: d.estado === 'emitida' && !original ? d.total + rectificado - cobrado : 0n, vencimientos: plazos, vence: original ? null : plazos.find((v) => v.pendiente > 0n)?.fecha ?? null,
    faltas: d.estado === 'borrador' ? queFalta(d, r, impuestos) : [],
  }
})

// ─── Cobros ───

export const registrarCobro = (c: Contexto, id: string, x: { fecha: string; importe: bigint; medio: MedioCobro }) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  const d = await bloquear(tx, c, id)
  const pendiente = await pendienteDe(tx, d)
  if (pendiente <= 0n) throw new NoSePuede(t('cobros.yaCobrada'))
  if (x.importe > pendiente) throw new NoSePuede(t('cobros.demasiado', { pendiente: euros(pendiente) }), 'importe')
  if (x.fecha > hoy()) throw new NoSePuede(t('cobros.fechaFutura'), 'fecha')
  if (x.fecha < d.fecha) throw new NoSePuede(t('cobros.fechaAntes', { fecha: verFecha(d.fecha) }), 'fecha')
  await moverDinero(tx, c, d, x)
  return { pendiente: pendiente - x.importe }
})

async function pendienteDe(tx: Tx, d: Documento) {
  if (d.estado !== 'emitida' || d.clase === 'rectificativa') throw new NoSePuede(t('cobros.sinEmitir'))
  const { rows: [r] } = await tx.execute<{ pendiente: string }>(sql`select pendiente from ventas_resumen where id = ${d.id}`)
  return BigInt(r!.pendiente)
}

/** Guarda un cobro, o una devolución si el importe es negativo, con su asiento. */
async function moverDinero(tx: Tx, c: Contexto, d: Documento, x: { fecha: string; importe: bigint; medio: MedioCobro }) {
  const [empresa] = await tx.select().from(empresas).where(eq(empresas.id, c.empresaId))
  const [contacto] = d.contactoId ? await tx.select().from(contactos).where(eq(contactos.id, d.contactoId)) : []
  const asientoId = await crearAsiento(tx, c.empresaId, {
    fecha: x.fecha, tipo: x.importe < 0n ? 'devolucion' : 'cobro', concepto: t(x.importe < 0n ? 'asientos.conceptoDevolucion' : 'asientos.conceptoCobro', { codigo: d.codigo!, cliente: d.cliente?.razonSocial ?? t('ventas.sinIdentificar') }), documentoId: d.id,
    apuntes: asientoCobro(x.importe, { tesoreria: await cuentaGeneral(tx, empresa!, raizMedio(x.medio)), cliente: await cuentaDeVenta(tx, empresa!, contacto ?? null) }),
  })
  await tx.insert(cobros).values({ empresaId: c.empresaId, documentoId: d.id, ...x, asientoId })
}

/** Devuelve dinero a un cliente que ya había pagado lo que después se ha corregido. */
export const devolverDinero = (c: Contexto, id: string, x: { fecha: string; importe: bigint; medio: MedioCobro }) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  const d = await bloquear(tx, c, id)
  const aDevolver = -(await pendienteDe(tx, d))
  if (aDevolver <= 0n) throw new NoSePuede(t('devoluciones.nada'))
  if (x.importe > aDevolver) throw new NoSePuede(t('devoluciones.demasiado', { importe: euros(aDevolver) }), 'importe')
  if (x.fecha > hoy()) throw new NoSePuede(t('cobros.fechaFutura'), 'fecha')
  if (x.fecha < d.fecha) throw new NoSePuede(t('cobros.fechaAntes', { fecha: verFecha(d.fecha) }), 'fecha')
  await moverDinero(tx, c, d, { ...x, importe: -x.importe })
  return { queda: aDevolver - x.importe }
})

/** Un cobro apuntado por error no se borra: se compensa con el asiento contrario. */
export const anularCobro = (c: Contexto, cobroId: string) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  const [k] = await tx.select().from(cobros).where(and(eq(cobros.empresaId, c.empresaId), eq(cobros.id, cobroId)))
  if (!k) throw new NoSePuede(t('cobros.noExiste'))
  // Se bloquea la factura, como al cobrar, y se vuelve a leer el cobro por si alguien se ha adelantado
  const d = await bloquear(tx, c, k.documentoId)
  const [actual] = await tx.select({ anuladoEn: cobros.anuladoEn }).from(cobros).where(eq(cobros.id, cobroId))
  if (actual!.anuladoEn) throw new NoSePuede(t('cobros.yaAnulado'))
  // Sin el cobro, la devolución que se hizo con él se quedaría sin sentido
  const { rows: [resto] } = await tx.execute<{ s: string }>(sql`select coalesce(sum(importe), 0) as s from cobros where documento_id = ${k.documentoId} and anulado_en is null and id <> ${cobroId}`)
  if (BigInt(resto!.s) < 0n) throw new NoSePuede(t('devoluciones.antes'))
  const { rows } = await tx.execute<{ cuenta: string; debe: string; haber: string }>(sql`select cuenta, debe, haber from apuntes where asiento_id = ${k.asientoId} order by orden desc`)
  const asientoAnulacionId = await crearAsiento(tx, c.empresaId, {
    fecha: hoy(), tipo: 'anulacion_cobro', concepto: t('asientos.conceptoAnulacion', { codigo: d.codigo!, cliente: d.cliente?.razonSocial ?? t('ventas.sinIdentificar') }), documentoId: k.documentoId,
    apuntes: rows.map((a) => ({ cuenta: a.cuenta, debe: BigInt(a.haber), haber: BigInt(a.debe) })),
  })
  await tx.update(cobros).set({ anuladoEn: new Date(), asientoAnulacionId }).where(eq(cobros.id, cobroId))
})

// ─── Listado y resumen ───

export const ORDENES = ['fecha', 'codigo', 'cliente', 'total', 'pendiente'] as const
export type Orden = (typeof ORDENES)[number]
export type FiltroFacturas = { q?: string; situacion?: Situacion; clase?: ClaseFactura; desde?: string; hasta?: string; contactoId?: string; orden?: Orden; sentido?: 'asc' | 'desc'; pagina?: number }
export type FilaFactura = { id: string; clase: ClaseFactura; estado: 'borrador' | 'emitida'; codigo: string | null; fecha: string; cliente: string | null; contactoId: string | null; base: bigint; total: bigint; cobrado: bigint; rectificado: bigint; pendiente: bigint; vence: string | null }

function condiciones(c: Contexto, f: FiltroFacturas) {
  const q = f.q?.trim().replace(/[\\%_]/g, '\\$&'), dia = hoy()
  const de: Record<Situacion, ReturnType<typeof sql>> = {
    borrador: sql`estado = 'borrador'`, cobrada: sql`estado = 'emitida' and clase <> 'rectificativa' and pendiente = 0 and total + rectificado <> 0`, vencida: sql`pendiente > 0 and vence < ${dia}`,
    parcial: sql`pendiente > 0 and cobrado > 0 and vence >= ${dia}`, pendiente: sql`pendiente > 0 and cobrado = 0 and vence >= ${dia}`,
    devolver: sql`pendiente < 0`, rectificada: sql`estado = 'emitida' and pendiente = 0 and rectificado <> 0 and total + rectificado = 0`, corrige: sql`estado = 'emitida' and clase = 'rectificativa'`,
  }
  return sql.join([
    sql`empresa_id = ${c.empresaId}`,
    ...(q ? [sql`(sin_tildes(coalesce(codigo, '')) like '%' || sin_tildes(${q}) || '%' or sin_tildes(coalesce(cliente, '')) like '%' || sin_tildes(${q}) || '%')`] : []),
    ...(f.situacion ? [de[f.situacion]] : []), ...(f.clase ? [sql`clase = ${f.clase}`] : []), ...(f.contactoId ? [sql`contacto_id = ${f.contactoId}`] : []),
    ...(f.desde ? [sql`fecha >= ${f.desde}`] : []), ...(f.hasta ? [sql`fecha <= ${f.hasta}`] : []),
  ], sql` and `)
}

const COLUMNA: Record<Orden, string> = { fecha: 'fecha', codigo: 'codigo', cliente: 'sin_tildes(cliente)', total: 'total', pendiente: 'pendiente' }

export const listarFacturas = (c: Contexto, f: FiltroFacturas, porPagina = POR_PAGINA) => conPermiso(c, 'ventas', 'ver', async (tx) => {
  const donde = condiciones(c, f)
  const sentido = sql.raw(f.sentido === 'asc' ? 'asc nulls first' : 'desc nulls last')
  const orden = f.orden && COLUMNA[f.orden] ? sql`${sql.raw(COLUMNA[f.orden])} ${sentido},` : sql``
  type Cruda = Omit<FilaFactura, 'base' | 'total' | 'cobrado' | 'rectificado' | 'pendiente'> & Record<'base' | 'total' | 'cobrado' | 'rectificado' | 'pendiente', string>
  const { rows } = await tx.execute<Cruda>(sql`select id, clase, estado, codigo, fecha, cliente, contacto_id as "contactoId", base, total, cobrado, rectificado, pendiente, vence from ventas_resumen
    where ${donde} order by ${orden} fecha desc, creado_en desc, id limit ${porPagina} offset ${((f.pagina ?? 1) - 1) * porPagina}`)
  const { rows: [n] } = await tx.execute<{ n: number; total: string; pendiente: string }>(sql`select count(*)::int as n, coalesce(sum(total) filter (where estado = 'emitida'), 0) as total, coalesce(sum(pendiente), 0) as pendiente from ventas_resumen where ${donde}`)
  return {
    filas: rows.map((r): FilaFactura => ({ ...r, base: BigInt(r.base), total: BigInt(r.total), cobrado: BigInt(r.cobrado), rectificado: BigInt(r.rectificado), pendiente: BigInt(r.pendiente) })),
    cuantos: n!.n, total: BigInt(n!.total), pendiente: BigInt(n!.pendiente),
  }
})

/** Cifras de Inicio. El mes anterior se compara hasta el mismo día, para no enfrentar 3 días con 31. */
export const resumenInicio = (c: Contexto, dia = hoy()) => conPermiso(c, 'ventas', 'ver', async (tx) => {
  const mes = inicioMes(dia), anterior = mesAnterior(dia)
  const { rows: [r] } = await tx.execute<Record<'facturado' | 'facturadoAntes' | 'cobrado' | 'cobradoAntes' | 'pendiente' | 'vencido', string> & { vencidas: number; emitidas: number; borradores: number }>(sql`
    with corte as (select least((${mes}::date - 1), (${anterior}::date + (${dia}::date - ${mes}::date))) as fin)
    select
      (select coalesce(sum(base), 0) from documentos_venta where estado = 'emitida' and empresa_id = ${c.empresaId} and fecha between ${mes} and ${dia}) as facturado,
      (select coalesce(sum(base), 0) from documentos_venta, corte where estado = 'emitida' and empresa_id = ${c.empresaId} and fecha between ${anterior} and corte.fin) as "facturadoAntes",
      (select coalesce(sum(importe), 0) from cobros where anulado_en is null and empresa_id = ${c.empresaId} and fecha between ${mes} and ${dia}) as cobrado,
      (select coalesce(sum(importe), 0) from cobros, corte where anulado_en is null and empresa_id = ${c.empresaId} and fecha between ${anterior} and corte.fin) as "cobradoAntes",
      v.* from (select coalesce(sum(pendiente), 0) as pendiente, coalesce(sum(pendiente) filter (where vence < ${dia}), 0) as vencido, (count(*) filter (where pendiente > 0 and vence < ${dia}))::int as vencidas,
        (count(*) filter (where estado = 'emitida'))::int as emitidas, (count(*) filter (where estado = 'borrador'))::int as borradores from ventas_resumen where empresa_id = ${c.empresaId}) v`)
  const lista = async (cuales: ReturnType<typeof sql>) => (await tx.execute<{ id: string; codigo: string; cliente: string; vence: string; pendiente: string }>(sql`
    select id, codigo, cliente, vence, pendiente from ventas_resumen where empresa_id = ${c.empresaId} and pendiente > 0 and ${cuales} order by vence, codigo limit 5`)).rows.map((x) => ({ ...x, pendiente: BigInt(x.pendiente) }))
  const b = (k: 'facturado' | 'facturadoAntes' | 'cobrado' | 'cobradoAntes' | 'pendiente' | 'vencido') => BigInt(r![k])
  return {
    facturado: b('facturado'), facturadoAntes: b('facturadoAntes'), cobrado: b('cobrado'), cobradoAntes: b('cobradoAntes'), pendiente: b('pendiente'), vencido: b('vencido'),
    vencidas: r!.vencidas, emitidas: r!.emitidas, borradores: r!.borradores, listaVencidas: await lista(sql`vence < ${dia}`), proximos: await lista(sql`vence >= ${dia}`),
  }
})

// ─── Series ───

export const listarSeries = (c: Contexto) => conPermiso(c, 'ventas', 'ver', (tx) => tx.select().from(series).where(eq(series.empresaId, c.empresaId)).orderBy(asc(series.clase), desc(series.predeterminada), asc(series.prefijo)))

export const crearSerie = (c: Contexto, d: { nombre: string; prefijo: string; clase?: ClaseFactura }) => conPermiso(c, 'ajustes', 'cambiar', async (tx) => {
  const r = await tx.insert(series).values({ empresaId: c.empresaId, ...d }).onConflictDoNothing().returning({ id: series.id })
  if (!r.length) throw new NoSePuede(t('series.repetida'), 'prefijo')
})

export const cambiarSerie = (c: Contexto, id: string, d: { predeterminada?: true; activa?: boolean }) => conPermiso(c, 'ajustes', 'cambiar', async (tx) => {
  const [s] = await tx.select().from(series).where(and(eq(series.empresaId, c.empresaId), eq(series.id, id))).for('update')
  if (!s) throw new NoSePuede(t('series.noExiste'))
  if (d.activa === false && s.predeterminada) throw new NoSePuede(t('series.esPredeterminada'))
  if (d.predeterminada) await tx.update(series).set({ predeterminada: false }).where(and(eq(series.empresaId, c.empresaId), eq(series.clase, s.clase), eq(series.predeterminada, true)))
  await tx.update(series).set({ ...d, ...(d.predeterminada ? { activa: true } : {}), actualizadoEn: new Date() }).where(eq(series.id, id))
})
