import { and, asc, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm'
import type { Contexto, Tx } from '@/db/conexion'
import { cobros, contactos, documentosVenta, empresas, lineasVenta, series, tiposImpuesto, vencimientos } from '@/db/esquema'
import { asientoCobro, asientoFactura, RAIZ, raizMedio } from '@/modulos/contabilidad/calculo'
import { crearAsiento, cuentaDeCliente, cuentaGeneral, siguiente } from '@/modulos/contabilidad/servicio'
import { euros, sumar } from '@/modulos/dinero/calculo'
import { fecha as verFecha, hoy, inicioMes, mesAnterior } from '@/modulos/dinero/fechas'
import { registrarAlta } from '@/modulos/facturacion/servicio'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conPermiso } from '@/modulos/permisos/servicio'
import { t } from '@/textos'
import { calcular, calcularVencimientos, pendientes } from './calculo'
import type { DatosBorrador } from './esquema'
import type { Fiscal, GrupoIva, MedioCobro, Situacion } from './tipos'

export const POR_PAGINA = 25

export type Falta = 'cliente' | 'clienteDatos' | 'empresaDatos' | 'lineas' | 'conceptos' | 'total' | 'fechaFutura' | 'fechaAnterior' | 'impuesto' | 'fechaOperacion'

type Documento = typeof documentosVenta.$inferSelect
type Linea = typeof lineasVenta.$inferSelect

const impuestosDe = async (tx: Tx, fecha: string) => new Map((await tx.select().from(tiposImpuesto)
  .where(sql`${tiposImpuesto.desde} <= ${fecha} and (${tiposImpuesto.hasta} is null or ${tiposImpuesto.hasta} >= ${fecha})`)).map((x) => [x.clave, x]))

const opciones = (d: Pick<Documento, 'descuento' | 'preciosConIva' | 'retencionPct'>) => ({ descuento: d.descuento, preciosConIva: d.preciosConIva, retencionPct: d.retencionPct })

async function bloquear(tx: Tx, c: Contexto, id: string) {
  const [d] = await tx.select().from(documentosVenta).where(and(eq(documentosVenta.empresaId, c.empresaId), eq(documentosVenta.id, id))).for('update')
  if (!d || d.eliminadoEn) throw new NoSePuede(t('ventas.noExiste'))
  return d
}

/** Crea o cambia un borrador, con sus importes calculados aquí. */
export const guardarBorrador = (c: Contexto, id: string | null, d: DatosBorrador) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  if (id && (await bloquear(tx, c, id)).estado !== 'borrador') throw new NoSePuede(t('ventas.yaEmitida'))
  const impuestos = await impuestosDe(tx, d.fecha)
  const retencion = d.retencion ? impuestos.get(d.retencion) : undefined
  const tipoDe = (x: Pick<DatosBorrador, 'descuento' | 'tipoDescuento'>) => (Number(x.descuento) ? x.tipoDescuento ?? 'comercial' : null)
  const lineas = d.lineas.map((l) => ({ ...l, tipoDescuento: tipoDe(l), ivaPct: impuestos.get(l.iva)?.porcentaje ?? '0' }))
  const { lineas: _, ...campos } = d
  void _
  const retencionPct = retencion?.porcentaje ?? '0'
  const r = calcular(lineas, { ...d, retencionPct })
  const valores = { ...campos, tipoDescuento: tipoDe(d), retencion: retencion?.clave ?? null, retencionPct, base: r.base, cuotaIva: r.cuotaIva, cuotaRetencion: r.cuotaRetencion, total: r.total, actualizadoEn: new Date() }
  const [doc] = id
    ? await tx.update(documentosVenta).set(valores).where(eq(documentosVenta.id, id)).returning({ id: documentosVenta.id })
    : await tx.insert(documentosVenta).values({ empresaId: c.empresaId, ...valores }).returning({ id: documentosVenta.id })
  // Se cambian las líneas en su sitio: así el historial solo recoge lo que de verdad ha cambiado
  const antes = id ? await tx.select({ id: lineasVenta.id }).from(lineasVenta).where(eq(lineasVenta.documentoId, id)).orderBy(asc(lineasVenta.orden)) : []
  const nuevas = lineas.map((l, orden) => ({ ...l, orden, importe: r.importes[orden]!, empresaId: c.empresaId, documentoId: doc!.id }))
  for (const [i, l] of nuevas.slice(0, antes.length).entries()) await tx.update(lineasVenta).set(l).where(eq(lineasVenta.id, antes[i]!.id))
  if (nuevas.length > antes.length) await tx.insert(lineasVenta).values(nuevas.slice(antes.length))
  if (antes.length > nuevas.length) await tx.delete(lineasVenta).where(inArray(lineasVenta.id, antes.slice(nuevas.length).map((x) => x.id)))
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
  if (!d) throw new NoSePuede(t('ventas.noExiste'))
  const { contactoId, serieId, descuento, tipoDescuento, preciosConIva, retencion, formaPago, plazos, notas } = d
  const lineas = await tx.select().from(lineasVenta).where(eq(lineasVenta.documentoId, id)).orderBy(asc(lineasVenta.orden))
  return { contactoId, serieId, fecha: hoy(), fechaOperacion: null, descuento, tipoDescuento, preciosConIva, retencion, formaPago, plazos, notas: notas ?? '', lineas: lineas.map(({ productoId, tipo, concepto, cantidad, precio, descuento, tipoDescuento, iva }) => ({ productoId, tipo, concepto, cantidad, precio, descuento, tipoDescuento, iva })) }
})

const datosEmpresa = (e: typeof empresas.$inferSelect): Fiscal => ({
  razonSocial: e.razonSocial, nombreComercial: e.nombreComercial, nif: e.nif ?? '', direccion: e.direccion, codigoPostal: e.codigoPostal, municipio: e.municipio, provincia: e.provincia,
  email: e.email, telefono: e.telefono, iban: e.iban, pie: e.pieFactura, color: e.colorFactura, logo: e.logo,
})
const datosContacto = (x: typeof contactos.$inferSelect): Fiscal => ({
  razonSocial: x.razonSocial, nombreComercial: x.nombreComercial, nif: x.nif ?? '', direccion: x.direccion, codigoPostal: x.codigoPostal, municipio: x.municipio, provincia: x.provincia, email: x.email, telefono: x.telefono,
})
const completo = (f: Fiscal) => !!(f.nif && f.direccion && f.codigoPostal && f.municipio && f.provincia)

async function reunir(tx: Tx, c: Contexto, d: Documento) {
  const lineas = await tx.select().from(lineasVenta).where(eq(lineasVenta.documentoId, d.id)).orderBy(asc(lineasVenta.orden))
  const [empresa] = await tx.select().from(empresas).where(eq(empresas.id, c.empresaId))
  const [contacto] = d.contactoId ? await tx.select().from(contactos).where(and(eq(contactos.empresaId, c.empresaId), eq(contactos.id, d.contactoId))) : []
  const [serie] = await tx.select().from(series).where(eq(series.id, d.serieId))
  return { lineas, empresa: empresa!, contacto: contacto ?? null, serie: serie! }
}

function queFalta(d: Documento, r: Awaited<ReturnType<typeof reunir>>, impuestos: Map<string, unknown>, dia = hoy()): Falta[] {
  const f: Falta[] = []
  if (!r.contacto) f.push('cliente')
  else if (!completo(datosContacto(r.contacto))) f.push('clienteDatos')
  if (!completo(datosEmpresa(r.empresa))) f.push('empresaDatos')
  if (!r.lineas.length) f.push('lineas')
  else {
    if (r.lineas.some((l) => !l.concepto)) f.push('conceptos')
    if (d.total <= 0n) f.push('total')
    if (r.lineas.some((l) => !impuestos.has(l.iva)) || (d.retencion && !impuestos.has(d.retencion))) f.push('impuesto')
  }
  if (d.fecha > dia) f.push('fechaFutura')
  if (r.serie.ultimaFecha && d.fecha < r.serie.ultimaFecha) f.push('fechaAnterior')
  if (d.fechaOperacion && d.fechaOperacion > d.fecha) f.push('fechaOperacion')
  return f
}

/**
 * Emite un borrador: número, copia fija de los datos, vencimientos, asiento y registro encadenado.
 * O se guarda todo, o nada. Después la base de datos impide cualquier cambio.
 */
export const emitirFactura = (c: Contexto, id: string) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  const d = await bloquear(tx, c, id)
  if (d.estado !== 'borrador') throw new NoSePuede(t('ventas.yaEmitida'))
  // Quien emita a la vez en la misma serie espera aquí hasta que esta termine
  await tx.select({ id: series.id }).from(series).where(eq(series.id, d.serieId)).for('update')
  if (d.contactoId) await tx.select({ id: contactos.id }).from(contactos).where(eq(contactos.id, d.contactoId)).for('update')
  const r = await reunir(tx, c, d)
  const impuestos = await impuestosDe(tx, d.fecha)
  const [falta] = queFalta(d, r, impuestos)
  if (falta) throw new NoSePuede(t(`faltas.${falta}`, { fecha: r.serie.ultimaFecha ? verFecha(r.serie.ultimaFecha) : '' }))

  const anio = Number(d.fecha.slice(0, 4))
  const numero = await siguiente(tx, c.empresaId, `serie:${d.serieId}`, anio)
  const codigo = `${r.serie.prefijo}${String(anio).slice(2)}-${String(numero).padStart(4, '0')}`
  const calculo = calcular(r.lineas, opciones(d))
  const desglose: GrupoIva[] = calculo.grupos.map((g) => ({ iva: g.iva, nombre: impuestos.get(g.iva)!.nombre, pct: g.pct, base: String(g.base), cuota: String(g.cuota), mencion: impuestos.get(g.iva)!.mencion }))
  const emisor = datosEmpresa(r.empresa), cliente = datosContacto(r.contacto!)

  await tx.insert(vencimientos).values(calcularVencimientos(d.fecha, calculo.total, d.plazos).map((v, orden) => ({ ...v, orden, empresaId: c.empresaId, documentoId: id })))
  const general = (raiz: string) => cuentaGeneral(tx, r.empresa, raiz)
  const apuntes = asientoFactura(calculo, {
    cliente: await cuentaDeCliente(tx, r.empresa, r.contacto!), retenciones: await general(RAIZ.retenciones), ventas: await general(RAIZ.ventas), servicios: await general(RAIZ.servicios), iva: await general(RAIZ.iva),
  })
  const asientoId = await crearAsiento(tx, c.empresaId, { fecha: d.fecha, tipo: 'factura_emitida', concepto: `${codigo} · ${cliente.razonSocial}`, documentoId: id, apuntes })
  await registrarAlta(tx, c.empresaId, { id, codigo, fecha: d.fecha, fechaOperacion: d.fechaOperacion, base: calculo.base, cuotaIva: calculo.cuotaIva, desglose, emisor, cliente, descripcion: r.lineas.map((l) => l.concepto).join('; ') })
  await tx.update(series).set({ ultimaFecha: d.fecha }).where(eq(series.id, d.serieId))
  await tx.update(documentosVenta).set({ estado: 'emitida', anio, numero, codigo, desglose, emisor, cliente, asientoId, emitidaEn: new Date(), actualizadoEn: new Date() }).where(eq(documentosVenta.id, id))
  return { codigo }
})

export type Factura = NonNullable<Awaited<ReturnType<typeof obtenerFactura>>>

export const obtenerFactura = (c: Contexto, id: string) => conPermiso(c, 'ventas', 'ver', async (tx) => {
  const [d] = await tx.select().from(documentosVenta).where(and(eq(documentosVenta.empresaId, c.empresaId), eq(documentosVenta.id, id)))
  if (!d) return null
  const r = await reunir(tx, c, d)
  const impuestos = await impuestosDe(tx, d.fecha)
  const listaCobros = await tx.select().from(cobros).where(eq(cobros.documentoId, id)).orderBy(asc(cobros.fecha), asc(cobros.creadoEn))
  const cobrado = sumar(listaCobros.filter((x) => !x.anuladoEn).map((x) => x.importe))
  const guardados = d.estado === 'emitida'
    ? await tx.select({ fecha: vencimientos.fecha, importe: vencimientos.importe }).from(vencimientos).where(eq(vencimientos.documentoId, id)).orderBy(asc(vencimientos.fecha), asc(vencimientos.orden))
    : calcularVencimientos(d.fecha, d.total, d.plazos)
  const plazos = pendientes(guardados, cobrado)
  const desglose: GrupoIva[] = d.desglose ?? calcular(r.lineas, opciones(d)).grupos.map((g) => ({ iva: g.iva, nombre: impuestos.get(g.iva)?.nombre ?? g.iva, pct: g.pct, base: String(g.base), cuota: String(g.cuota), mencion: impuestos.get(g.iva)?.mencion ?? null }))
  return {
    ...d, desglose, lineas: r.lineas as Linea[], serie: r.serie, contacto: r.contacto, emisor: d.emisor ?? datosEmpresa(r.empresa), cliente: d.cliente ?? (r.contacto && datosContacto(r.contacto)),
    cobros: listaCobros, cobrado, pendiente: d.estado === 'emitida' ? d.total - cobrado : 0n, vencimientos: plazos, vence: plazos.find((v) => v.pendiente > 0n)?.fecha ?? null,
    faltas: d.estado === 'borrador' ? queFalta(d, r, impuestos) : [],
  }
})

// ─── Cobros ───

export const registrarCobro = (c: Contexto, id: string, x: { fecha: string; importe: bigint; medio: MedioCobro }) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  const d = await bloquear(tx, c, id)
  if (d.estado !== 'emitida') throw new NoSePuede(t('cobros.sinEmitir'))
  const [{ s }] = await tx.select({ s: sql<string>`coalesce(sum(${cobros.importe}), 0)` }).from(cobros).where(and(eq(cobros.documentoId, id), sql`${cobros.anuladoEn} is null`)) as [{ s: string }]
  const pendiente = d.total - BigInt(s)
  if (pendiente <= 0n) throw new NoSePuede(t('cobros.yaCobrada'))
  if (x.importe > pendiente) throw new NoSePuede(t('cobros.demasiado', { pendiente: euros(pendiente) }), 'importe')
  if (x.fecha > hoy()) throw new NoSePuede(t('cobros.fechaFutura'), 'fecha')
  if (x.fecha < d.fecha) throw new NoSePuede(t('cobros.fechaAntes', { fecha: verFecha(d.fecha) }), 'fecha')
  const [empresa] = await tx.select().from(empresas).where(eq(empresas.id, c.empresaId))
  const [contacto] = await tx.select().from(contactos).where(eq(contactos.id, d.contactoId!))
  const asientoId = await crearAsiento(tx, c.empresaId, {
    fecha: x.fecha, tipo: 'cobro', concepto: t('asientos.conceptoCobro', { codigo: d.codigo!, cliente: d.cliente!.razonSocial }), documentoId: id,
    apuntes: asientoCobro(x.importe, { tesoreria: await cuentaGeneral(tx, empresa!, raizMedio(x.medio)), cliente: contacto!.cuentaCliente! }),
  })
  await tx.insert(cobros).values({ empresaId: c.empresaId, documentoId: id, ...x, asientoId })
  return { pendiente: pendiente - x.importe }
})

/** Un cobro apuntado por error no se borra: se compensa con el asiento contrario. */
export const anularCobro = (c: Contexto, cobroId: string) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  const [k] = await tx.select().from(cobros).where(and(eq(cobros.empresaId, c.empresaId), eq(cobros.id, cobroId)))
  if (!k) throw new NoSePuede(t('cobros.noExiste'))
  // Se bloquea la factura, como al cobrar, y se vuelve a leer el cobro por si alguien se ha adelantado
  const d = await bloquear(tx, c, k.documentoId)
  const [actual] = await tx.select({ anuladoEn: cobros.anuladoEn }).from(cobros).where(eq(cobros.id, cobroId))
  if (actual!.anuladoEn) throw new NoSePuede(t('cobros.yaAnulado'))
  const { rows } = await tx.execute<{ cuenta: string; debe: string; haber: string }>(sql`select cuenta, debe, haber from apuntes where asiento_id = ${k.asientoId} order by orden desc`)
  const asientoAnulacionId = await crearAsiento(tx, c.empresaId, {
    fecha: hoy(), tipo: 'anulacion_cobro', concepto: t('asientos.conceptoAnulacion', { codigo: d.codigo!, cliente: d.cliente!.razonSocial }), documentoId: k.documentoId,
    apuntes: rows.map((a) => ({ cuenta: a.cuenta, debe: BigInt(a.haber), haber: BigInt(a.debe) })),
  })
  await tx.update(cobros).set({ anuladoEn: new Date(), asientoAnulacionId }).where(eq(cobros.id, cobroId))
})

// ─── Listado y resumen ───

export const ORDENES = ['fecha', 'codigo', 'cliente', 'total', 'pendiente'] as const
export type Orden = (typeof ORDENES)[number]
export type FiltroFacturas = { q?: string; situacion?: Situacion; desde?: string; hasta?: string; contactoId?: string; orden?: Orden; sentido?: 'asc' | 'desc'; pagina?: number }
export type FilaFactura = { id: string; estado: 'borrador' | 'emitida'; codigo: string | null; fecha: string; cliente: string | null; contactoId: string | null; base: bigint; total: bigint; cobrado: bigint; pendiente: bigint; vence: string | null }

function condiciones(c: Contexto, f: FiltroFacturas) {
  const q = f.q?.trim().replace(/[\\%_]/g, '\\$&'), dia = hoy()
  const de: Record<Situacion, ReturnType<typeof sql>> = {
    borrador: sql`estado = 'borrador'`, cobrada: sql`estado = 'emitida' and pendiente = 0`, vencida: sql`pendiente > 0 and vence < ${dia}`,
    parcial: sql`pendiente > 0 and cobrado > 0 and vence >= ${dia}`, pendiente: sql`pendiente > 0 and cobrado = 0 and vence >= ${dia}`,
  }
  return sql.join([
    sql`empresa_id = ${c.empresaId}`,
    ...(q ? [sql`(sin_tildes(coalesce(codigo, '')) like '%' || sin_tildes(${q}) || '%' or sin_tildes(coalesce(cliente, '')) like '%' || sin_tildes(${q}) || '%')`] : []),
    ...(f.situacion ? [de[f.situacion]] : []), ...(f.contactoId ? [sql`contacto_id = ${f.contactoId}`] : []),
    ...(f.desde ? [sql`fecha >= ${f.desde}`] : []), ...(f.hasta ? [sql`fecha <= ${f.hasta}`] : []),
  ], sql` and `)
}

const COLUMNA: Record<Orden, string> = { fecha: 'fecha', codigo: 'codigo', cliente: 'sin_tildes(cliente)', total: 'total', pendiente: 'pendiente' }

export const listarFacturas = (c: Contexto, f: FiltroFacturas, porPagina = POR_PAGINA) => conPermiso(c, 'ventas', 'ver', async (tx) => {
  const donde = condiciones(c, f)
  const sentido = sql.raw(f.sentido === 'asc' ? 'asc nulls first' : 'desc nulls last')
  const orden = f.orden && COLUMNA[f.orden] ? sql`${sql.raw(COLUMNA[f.orden])} ${sentido},` : sql``
  type Cruda = Omit<FilaFactura, 'base' | 'total' | 'cobrado' | 'pendiente'> & Record<'base' | 'total' | 'cobrado' | 'pendiente', string>
  const { rows } = await tx.execute<Cruda>(sql`select id, estado, codigo, fecha, cliente, contacto_id as "contactoId", base, total, cobrado, pendiente, vence from ventas_resumen
    where ${donde} order by ${orden} fecha desc, creado_en desc, id limit ${porPagina} offset ${((f.pagina ?? 1) - 1) * porPagina}`)
  const { rows: [n] } = await tx.execute<{ n: number; total: string; pendiente: string }>(sql`select count(*)::int as n, coalesce(sum(total) filter (where estado = 'emitida'), 0) as total, coalesce(sum(pendiente), 0) as pendiente from ventas_resumen where ${donde}`)
  return {
    filas: rows.map((r): FilaFactura => ({ ...r, base: BigInt(r.base), total: BigInt(r.total), cobrado: BigInt(r.cobrado), pendiente: BigInt(r.pendiente) })),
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

export const listarSeries = (c: Contexto) => conPermiso(c, 'ventas', 'ver', (tx) => tx.select().from(series).where(eq(series.empresaId, c.empresaId)).orderBy(desc(series.predeterminada), asc(series.prefijo)))

export const crearSerie = (c: Contexto, d: { nombre: string; prefijo: string }) => conPermiso(c, 'ajustes', 'cambiar', async (tx) => {
  const r = await tx.insert(series).values({ empresaId: c.empresaId, ...d }).onConflictDoNothing().returning({ id: series.id })
  if (!r.length) throw new NoSePuede(t('series.repetida'), 'prefijo')
})

export const cambiarSerie = (c: Contexto, id: string, d: { predeterminada?: true; activa?: boolean }) => conPermiso(c, 'ajustes', 'cambiar', async (tx) => {
  const [s] = await tx.select().from(series).where(and(eq(series.empresaId, c.empresaId), eq(series.id, id))).for('update')
  if (!s) throw new NoSePuede(t('series.noExiste'))
  if (d.activa === false && s.predeterminada) throw new NoSePuede(t('series.esPredeterminada'))
  if (d.predeterminada) await tx.update(series).set({ predeterminada: false }).where(and(eq(series.empresaId, c.empresaId), eq(series.predeterminada, true)))
  await tx.update(series).set({ ...d, ...(d.predeterminada ? { activa: true } : {}), actualizadoEn: new Date() }).where(eq(series.id, id))
})
