import { and, asc, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm'
import type { Contexto, Tx } from '@/db/conexion'
import { contactos, documentosPrevios, empresas, lineasPrevias, series } from '@/db/esquema'
import { D } from '@/modulos/dinero/calculo'
import { fecha as verFecha, hoy } from '@/modulos/dinero/fechas'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conPermiso } from '@/modulos/permisos/servicio'
import { calcular } from '@/modulos/ventas/calculo'
import { conOrigen, conTipos, datosContacto, datosEmpresa, desglosar, exigirSerie, impuestosDe, llevaRecargo, numerar, opciones, valorar, type Impuesto } from '@/modulos/ventas/comun'
import { documentosOrigen, origenesDe, refrescar } from '@/modulos/ventas/origenes'
import { escribirBorrador } from '@/modulos/ventas/servicio'
import { t } from '@/textos'
import type { DatosPrevio } from './esquema'
import { CONVERTIBLES, DESTINOS, ESTADO_LISTO, type Avance, type ClasePrevio, type Destino, type EstadoPrevio, type SituacionPrevio } from './tipos'

export const POR_PAGINA = 25
type Documento = typeof documentosPrevios.$inferSelect
type Linea = typeof lineasPrevias.$inferSelect

const lineasDe = (tx: Tx, id: string) => tx.select().from(lineasPrevias).where(eq(lineasPrevias.documentoId, id)).orderBy(asc(lineasPrevias.orden))

async function bloquear(tx: Tx, c: Contexto, id: string) {
  const [d] = await tx.select().from(documentosPrevios).where(and(eq(documentosPrevios.empresaId, c.empresaId), eq(documentosPrevios.id, id))).for('update')
  if (!d || d.eliminadoEn) throw new NoSePuede(t('previos.noExiste'))
  return d
}

export const guardarPrevio = (c: Contexto, id: string | null, entrada: DatosPrevio) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  const antes = id ? await bloquear(tx, c, id) : null
  if (antes && antes.estado !== 'borrador') throw new NoSePuede(t('previos.noEsBorrador'))
  return escribirPrevio(tx, c, antes, entrada)
})

async function escribirPrevio(tx: Tx, c: Contexto, antes: Documento | null, entrada: DatosPrevio, enlazar = false) {
  const clase = antes?.clase ?? entrada.clase
  await exigirSerie(tx, c, entrada.serieId, clase)
  const conRecargo = await llevaRecargo(tx, c, entrada.contactoId)
  const { lineas: _, clase: __, ...campos } = entrada
  void _; void __
  const { lineas, importes, ...calculado } = valorar(entrada, await impuestosDe(tx, entrada.fecha), conRecargo)
  const valores = { ...campos, ...calculado, conRecargo, actualizadoEn: new Date() }
  const id = antes?.id
  const [doc] = id
    ? await tx.update(documentosPrevios).set(valores).where(eq(documentosPrevios.id, id)).returning({ id: documentosPrevios.id })
    : await tx.insert(documentosPrevios).values({ empresaId: c.empresaId, clase, ...valores }).returning({ id: documentosPrevios.id })
  const suyas = id ? await lineasDe(tx, id) : []
  const nuevas = conOrigen(lineas, suyas, enlazar).map((l, orden) => ({ ...l, orden, importe: importes[orden]!, empresaId: c.empresaId, documentoId: doc!.id }))
  // Se cambian las líneas en su sitio: así el historial solo recoge lo que de verdad ha cambiado
  for (const [i, l] of nuevas.slice(0, suyas.length).entries()) await tx.update(lineasPrevias).set(l).where(eq(lineasPrevias.id, suyas[i]!.id))
  if (nuevas.length > suyas.length) await tx.insert(lineasPrevias).values(nuevas.slice(suyas.length))
  if (suyas.length > nuevas.length) await tx.delete(lineasPrevias).where(inArray(lineasPrevias.id, suyas.slice(nuevas.length).map((x) => x.id)))
  await refrescar(tx, [...suyas, ...nuevas].map((x) => x.origenId))
  return doc!.id
}

const FALTAS = ['cliente', 'lineas', 'conceptos', 'total', 'impuesto', 'fechaFutura', 'fechaLimite'] as const
export type FaltaPrevio = (typeof FALTAS)[number]

function queFalta(d: Documento, lineas: Linea[], impuestos: Map<string, Impuesto>): FaltaPrevio[] {
  const si: Record<FaltaPrevio, boolean> = {
    cliente: !d.contactoId, lineas: !lineas.length, conceptos: lineas.some((l) => !l.concepto), total: d.total < 0n,
    impuesto: lineas.some((l) => !impuestos.has(l.iva)) || !!(d.retencion && !impuestos.has(d.retencion)),
    // Lo entregado ya ha pasado
    fechaFutura: d.clase === 'albaran' && d.fecha > hoy(), fechaLimite: !!d.fechaLimite && d.fechaLimite < d.fecha,
  }
  return FALTAS.filter((f) => si[f])
}

/** Termina el borrador: recibe su número y se guarda copia de lo que se le da al cliente. No hace ningún asiento. */
export const terminarPrevio = (c: Contexto, id: string) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  const d = await bloquear(tx, c, id)
  if (d.estado !== 'borrador') throw new NoSePuede(t('previos.noEsBorrador'))
  const lineas = await lineasDe(tx, id), impuestos = await impuestosDe(tx, d.fecha)
  const [falta] = queFalta(d, lineas, impuestos)
  if (falta) throw new NoSePuede(t(`faltas.${falta}`))
  const [empresa] = await tx.select().from(empresas).where(eq(empresas.id, c.empresaId))
  const [contacto] = await tx.select().from(contactos).where(eq(contactos.id, d.contactoId!))
  const [serie] = await tx.select().from(series).where(eq(series.id, d.serieId))
  const codigo = d.codigo ?? (await numerar(tx, c, serie!, d.fecha)).codigo
  await tx.update(documentosPrevios).set({
    estado: ESTADO_LISTO[d.clase], codigo, emisor: datosEmpresa(empresa!), cliente: datosContacto(contacto!), desglose: desglosar(calcular(conTipos(lineas, impuestos), opciones(d)), impuestos), actualizadoEn: new Date(),
  }).where(eq(documentosPrevios.id, id))
  await refrescar(tx, lineas.map((l) => l.origenId))
  return { codigo }
})

/** A qué estados puede ir cada uno. A «borrador» se vuelve para corregirlo. */
const PASOS: Record<ClasePrevio, Partial<Record<EstadoPrevio, readonly EstadoPrevio[]>>> = {
  presupuesto: { enviado: ['aceptado', 'rechazado', 'borrador'], aceptado: ['enviado', 'rechazado', 'borrador'], rechazado: ['enviado', 'borrador'] },
  proforma: { enviado: ['borrador'] }, pedido: { confirmado: ['cancelado', 'borrador'], cancelado: ['confirmado'] }, albaran: { entregado: ['borrador'] },
}

export const cambiarEstado = (c: Contexto, id: string, estado: EstadoPrevio) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  const d = await bloquear(tx, c, id)
  if (!PASOS[d.clase][d.estado]?.includes(estado)) throw new NoSePuede(t('previos.pasoImposible'))
  const suyos = await derivados(tx, id)
  // Con algo ya hecho a partir de él, cambiarlo lo dejaría contando otra cosa
  const usado = estado === 'borrador' || ((estado === 'rechazado' || (d.clase === 'presupuesto' && estado === 'enviado')) && d.tomado !== 'nada')
  if (usado && suyos.length) throw new NoSePuede(t('previos.yaUsado', { codigo: suyos[0]!.codigo ?? t('previos.unBorrador') }))
  if (estado === 'borrador') {
    // Solo quedan enlaces desde la papelera: se sueltan, porque estas líneas pueden cambiar
    for (const tabla of ['lineas_venta', 'lineas_previas']) await tx.execute(sql`update ${sql.raw(tabla)} set origen_id = null where origen_id in (select id from lineas_previas where documento_id = ${id})`)
  }
  await tx.update(documentosPrevios).set({ estado, ...(estado === 'borrador' ? { emisor: null, cliente: null, desglose: null } : {}), actualizadoEn: new Date() }).where(eq(documentosPrevios.id, id))
  await refrescar(tx, await origenesDe(tx, d.clase, id), estado === 'confirmado')
})

export const papeleraPrevio = (c: Contexto, id: string, dentro: boolean) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  const [d] = await tx.update(documentosPrevios).set({ eliminadoEn: dentro ? new Date() : null, actualizadoEn: new Date() })
    .where(and(eq(documentosPrevios.empresaId, c.empresaId), eq(documentosPrevios.id, id), eq(documentosPrevios.estado, 'borrador'))).returning({ clase: documentosPrevios.clase })
  if (!d) throw new NoSePuede(t('previos.noEsBorrador'))
  await refrescar(tx, await origenesDe(tx, d.clase, id), !dentro)
  return d.clase
})

export type Derivado = { id: string; clase: ClasePrevio | 'factura'; codigo: string | null; fecha: string; total: bigint }
/** Documentos que han salido de este. */
async function derivados(tx: Tx, id: string): Promise<Derivado[]> {
  const { rows } = await tx.execute<Omit<Derivado, 'total'> & { total: string }>(sql`
    select id, clase, codigo, fecha, total from (
      select d.id, 'factura' as clase, d.codigo, d.fecha, d.total, d.creado_en, d.eliminado_en from documentos_venta d where d.id in (select h.documento_id from lineas_venta h join lineas_previas o on o.id = h.origen_id where o.documento_id = ${id})
      union all select d.id, d.clase, d.codigo, d.fecha, d.total, d.creado_en, d.eliminado_en from documentos_previos d where d.id in (select h.documento_id from lineas_previas h join lineas_previas o on o.id = h.origen_id where o.documento_id = ${id})
    ) x where eliminado_en is null order by creado_en`)
  return rows.map((x) => ({ ...x, total: BigInt(x.total) }))
}

export type Previo = NonNullable<Awaited<ReturnType<typeof obtenerPrevio>>>

export const obtenerPrevio = (c: Contexto, id: string) => conPermiso(c, 'ventas', 'ver', async (tx) => {
  const [d] = await tx.select().from(documentosPrevios).where(and(eq(documentosPrevios.empresaId, c.empresaId), eq(documentosPrevios.id, id)))
  if (!d) return null
  const lineas = await lineasDe(tx, id)
  const [empresa] = await tx.select().from(empresas).where(eq(empresas.id, c.empresaId))
  const [contacto] = d.contactoId ? await tx.select().from(contactos).where(eq(contactos.id, d.contactoId)) : []
  const impuestos = d.estado === 'borrador' ? await impuestosDe(tx, d.fecha) : null
  return {
    ...d, lineas, contacto: contacto ?? null, emisor: d.emisor ?? datosEmpresa(empresa!), cliente: d.cliente ?? (contacto ? datosContacto(contacto) : null),
    desglose: d.desglose ?? desglosar(calcular(conTipos(lineas, impuestos!), opciones(d)), impuestos!), faltas: impuestos ? queFalta(d, lineas, impuestos) : [],
    origenes: await documentosOrigen(tx, lineas.map((l) => l.origenId)), derivados: await derivados(tx, id),
    destinos: CONVERTIBLES.includes(d.estado) && d.tomado !== 'todo' ? DESTINOS[d.clase] : [], pasos: PASOS[d.clase][d.estado] ?? [],
  }
})

/** Lo que queda de una línea por pasar a otro documento. Las líneas en negativo descuentan, y también se gastan. */
const queda = (l: Linea) => { const q = new D(l.cantidad).minus(l.tomado); return new D(l.cantidad).isNegative() === q.isNegative() ? q : new D(0) }

/**
 * Hace el documento siguiente, en borrador y con lo que falta por pasar. Quien lo revise puede bajar cantidades: el resto sigue pendiente.
 * Varios albaranes del mismo cliente pueden ir juntos a una factura.
 */
export const convertir = (c: Contexto, ids: string[], destino: Destino) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  const docs: Documento[] = []
  for (const id of [...new Set(ids)].sort()) docs.push(await bloquear(tx, c, id))
  docs.sort((a, b) => (a.fecha + a.codigo < b.fecha + b.codigo ? -1 : 1))
  const [p] = docs
  if (!p) throw new NoSePuede(t('previos.elige'))
  if (docs.some((d) => !DESTINOS[d.clase].includes(destino) || !CONVERTIBLES.includes(d.estado))) throw new NoSePuede(t('previos.pasoImposible'))
  if (docs.length > 1) {
    if (docs.some((d) => d.clase !== 'albaran')) throw new NoSePuede(t('previos.soloAlbaranes'))
    if (docs.some((d) => d.contactoId !== p.contactoId)) throw new NoSePuede(t('previos.otroCliente'))
    // Artículo 13 del RD 1619/2012: una factura solo reúne operaciones del mismo mes natural
    if (docs.some((d) => d.fecha.slice(0, 7) !== p.fecha.slice(0, 7))) throw new NoSePuede(t('previos.otroMes'))
    const condiciones = (d: Documento) => [d.preciosConIva, d.descuento, d.tipoDescuento, d.retencion].join('|')
    if (docs.some((d) => condiciones(d) !== condiciones(p))) throw new NoSePuede(t('previos.otrasCondiciones'))
  }
  const lineas = []
  for (const d of docs) {
    for (const l of await lineasDe(tx, d.id)) {
      const cantidad = destino === 'proforma' ? new D(l.cantidad) : queda(l)
      if (!cantidad.isZero()) lineas.push({ productoId: l.productoId, tipo: l.tipo, concepto: l.concepto, cantidad: cantidad.toString(), precio: l.precio, descuento: l.descuento, tipoDescuento: l.tipoDescuento, iva: l.iva, origenId: l.id })
    }
  }
  if (!lineas.length) throw new NoSePuede(t('previos.nadaPendiente'))
  // Quien pide lo presupuestado, lo ha aceptado
  if (p.clase === 'presupuesto' && p.estado === 'enviado' && destino !== 'proforma') await tx.update(documentosPrevios).set({ estado: 'aceptado', actualizadoEn: new Date() }).where(eq(documentosPrevios.id, p.id))
  const [serie] = await tx.select({ id: series.id }).from(series).where(and(eq(series.empresaId, c.empresaId), eq(series.clase, destino), eq(series.predeterminada, true)))
  const dia = hoy(), ultima = docs.at(-1)!.fecha
  const comun = { contactoId: p.contactoId, serieId: serie!.id, fecha: dia, descuento: p.descuento, tipoDescuento: p.tipoDescuento, preciosConIva: p.preciosConIva, retencion: p.retencion, formaPago: p.formaPago, plazos: p.plazos, lineas }
  const propias = docs.length === 1 ? p.notas : null
  if (destino !== 'factura') return { clase: destino, id: await escribirPrevio(tx, c, null, { ...comun, clase: destino, fechaLimite: null, notas: propias }, true) }
  const referencia = t('previos.referencia', { documentos: docs.map((d) => t('previos.referenciaUno', { clase: t(`clases.${d.clase}`).toLowerCase(), codigo: d.codigo!, fecha: verFecha(d.fecha) })).join('; ') })
  // Si se entregó otro día, la factura tiene que decirlo (artículo 6.1.i)
  const fechaOperacion = p.clase === 'albaran' && ultima < dia ? ultima : null
  return { clase: destino, id: await escribirBorrador(tx, c, null, { ...comun, clase: 'factura', fechaOperacion, notas: [propias, referencia].filter(Boolean).join('\n').slice(0, 2000) }, true) }
})

export const duplicarPrevio = (c: Contexto, id: string) => conPermiso(c, 'ventas', 'cambiar', async (tx) => {
  const [d] = await tx.select().from(documentosPrevios).where(and(eq(documentosPrevios.empresaId, c.empresaId), eq(documentosPrevios.id, id)))
  if (!d) throw new NoSePuede(t('previos.noExiste'))
  return { ...d, fecha: hoy(), fechaLimite: null, lineas: await lineasDe(tx, id) }
})

// ─── Listado ───

export type FiltroPrevios = { clase?: ClasePrevio; q?: string; situacion?: SituacionPrevio; desde?: string; hasta?: string; contactoId?: string; pagina?: number; orden?: OrdenPrevio; sentido?: 'asc' | 'desc' }
export const ORDENES_PREVIO = ['fecha', 'codigo', 'cliente', 'total'] as const
export type OrdenPrevio = (typeof ORDENES_PREVIO)[number]
export type FilaPrevio = { id: string; clase: ClasePrevio; estado: EstadoPrevio; codigo: string | null; fecha: string; fechaLimite: string | null; cliente: string | null; contactoId: string | null; tomado: Avance; servido: Avance; facturado: Avance; base: bigint; total: bigint }

function condiciones(c: Contexto, f: FiltroPrevios) {
  const q = f.q?.trim().replace(/[\\%_]/g, '\\$&'), dia = hoy()
  const caduco = sql`(d.clase in ('presupuesto', 'proforma') and d.estado = 'enviado' and coalesce(d.fecha_limite < ${dia}, false))`
  const de: Record<SituacionPrevio, ReturnType<typeof sql>> = {
    borrador: sql`d.estado = 'borrador'`, rechazado: sql`d.estado = 'rechazado'`, cancelado: sql`d.estado = 'cancelado'`,
    enviado: sql`d.estado = 'enviado' and d.facturado <> 'todo' and not ${caduco}`, caducado: sql`d.facturado <> 'todo' and ${caduco}`, aceptado: sql`d.estado = 'aceptado' and d.facturado <> 'todo'`,
    facturado: sql`d.facturado = 'todo' and d.estado in ('enviado', 'aceptado', 'entregado')`, entregado: sql`d.estado = 'entregado' and d.facturado <> 'todo'`,
    confirmado: sql`d.estado = 'confirmado' and d.servido = 'nada'`, servido_parte: sql`d.estado = 'confirmado' and d.servido = 'parte'`, servido: sql`d.estado = 'confirmado' and d.servido = 'todo'`,
  }
  return sql.join([
    sql`d.empresa_id = ${c.empresaId} and d.eliminado_en is null`, ...(f.clase ? [sql`d.clase = ${f.clase}`] : []),
    ...(q ? [sql`(sin_tildes(coalesce(d.codigo, '')) like '%' || sin_tildes(${q}) || '%' or sin_tildes(coalesce(d.cliente ->> 'razonSocial', k.razon_social, '')) like '%' || sin_tildes(${q}) || '%')`] : []),
    ...(f.situacion ? [de[f.situacion]] : []), ...(f.contactoId ? [sql`d.contacto_id = ${f.contactoId}`] : []), ...(f.desde ? [sql`d.fecha >= ${f.desde}`] : []), ...(f.hasta ? [sql`d.fecha <= ${f.hasta}`] : []),
  ], sql` and `)
}

const COLUMNA: Record<OrdenPrevio, string> = { fecha: 'fecha', codigo: 'codigo', cliente: 'sin_tildes(cliente)', total: 'total' }

export const listarPrevios = (c: Contexto, f: FiltroPrevios, porPagina = POR_PAGINA) => conPermiso(c, 'ventas', 'ver', async (tx) => {
  const donde = condiciones(c, f), desdeDonde = sql`from documentos_previos d left join contactos k on k.id = d.contacto_id where ${donde}`
  const orden = f.orden && COLUMNA[f.orden] ? sql.raw(`${COLUMNA[f.orden]} ${f.sentido === 'asc' ? 'asc nulls first' : 'desc nulls last'},`) : sql``
  const { rows } = await tx.execute<Omit<FilaPrevio, 'base' | 'total'> & { base: string; total: string }>(sql`select id, clase, estado, codigo, fecha, "fechaLimite", cliente, "contactoId", tomado, servido, facturado, base, total from (
    select d.id, d.clase, d.estado, d.codigo, d.fecha, d.fecha_limite as "fechaLimite", coalesce(d.cliente ->> 'razonSocial', k.razon_social) as cliente, d.contacto_id as "contactoId", d.tomado, d.servido, d.facturado, d.base, d.total, d.creado_en ${desdeDonde}
  ) x order by ${orden} fecha desc, creado_en desc, id limit ${porPagina} offset ${((f.pagina ?? 1) - 1) * porPagina}`)
  const { rows: [n] } = await tx.execute<{ n: number; total: string }>(sql`select count(*)::int as n, coalesce(sum(d.total), 0) as total ${desdeDonde}`)
  return { filas: rows.map((r): FilaPrevio => ({ ...r, base: BigInt(r.base), total: BigInt(r.total) })), cuantos: n!.n, total: BigInt(n!.total) }
})

export const listarPapeleraPrevios = (c: Contexto, clase: ClasePrevio) => conPermiso(c, 'ventas', 'ver', (tx) =>
  tx.select({ id: documentosPrevios.id, codigo: documentosPrevios.codigo, fecha: documentosPrevios.fecha, total: documentosPrevios.total, cliente: contactos.razonSocial }).from(documentosPrevios)
    .leftJoin(contactos, eq(contactos.id, documentosPrevios.contactoId)).where(and(eq(documentosPrevios.empresaId, c.empresaId), eq(documentosPrevios.clase, clase), isNotNull(documentosPrevios.eliminadoEn))).orderBy(desc(documentosPrevios.eliminadoEn)).limit(100))
