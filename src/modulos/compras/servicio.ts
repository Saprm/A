import { and, asc, desc, eq, inArray, isNotNull, isNull, ne, or, sql, type SQL } from 'drizzle-orm'
import type { Contexto, Tx } from '@/db/conexion'
import { activos, contactos, cuentas, documentosCompra, empleados, empresas, gastosRecurrentes, lecturasOcr, lineasCompra, pagos, planCuentas, tiposImpuesto, tramos, type TipoAsiento } from '@/db/esquema'
import { asientoGasto, asientoPago, RAIZ, raizMedio, raizProveedor, subcuenta } from '@/modulos/contabilidad/calculo'
import { alReves, asegurarCuentas, crearAsiento, cuentaAutonomo, cuentaDeEmpleado, cuentaDeProveedor, cuentaGeneral, exigirMesAbierto, nombresDeCuentas, siguiente } from '@/modulos/contabilidad/servicio'
import type { DatosContacto } from '@/modulos/contactos/esquema'
import { D, euros, sumar } from '@/modulos/dinero/calculo'
import { hoy, sumarMeses } from '@/modulos/dinero/fechas'
import { exigirRepartos } from '@/modulos/etiquetas/servicio'
import { empleadoDe, miEmpleado, saldoDe } from '@/modulos/empleados/servicio'
import { esUE, zonaCliente } from '@/modulos/paises'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conGastos, conPermiso } from '@/modulos/permisos/servicio'
import { datosContacto, impuestosDe, type Impuesto } from '@/modulos/ventas/comun'
import type { MedioCobro } from '@/modulos/ventas/tipos'
import { t } from '@/textos'
import { cuotaDe, principal, resumir } from './calculo'
import { ADMITIDA, buscarCuentas, type OpcionCuenta } from './cuentas'
import type { DatosGasto } from './esquema'
import { textoFaltaGasto, type FaltaGasto } from './faltas'
import { tarjetaDe } from './tarjetas'
import { IVAS_COMPRA, type ClaseCompra, type MedioPago, type MotivoDuplicado, type Regimen, type SituacionCompra } from './tipos'

export const POR_PAGINA = 25

type Documento = typeof documentosCompra.$inferSelect
type Linea = typeof lineasCompra.$inferSelect
type Tramo = typeof tramos.$inferSelect
type Contacto = typeof contactos.$inferSelect

export const empresaDe = async (tx: Tx, c: Contexto) => (await tx.select().from(empresas).where(eq(empresas.id, c.empresaId)))[0]!
const contactoDe = async (tx: Tx, c: Contexto, id: string | null) => (id ? (await tx.select().from(contactos).where(and(eq(contactos.empresaId, c.empresaId), eq(contactos.id, id))))[0] ?? null : null)
const lineasDe = (tx: Tx, id: string) => tx.select().from(lineasCompra).where(eq(lineasCompra.documentoId, id)).orderBy(asc(lineasCompra.orden))

/** Un gasto de otra persona no existe para quien solo accede a los suyos. */
export async function bloquear(tx: Tx, c: Contexto, id: string, soloMios: boolean) {
  const [d] = await tx.select().from(documentosCompra).where(and(eq(documentosCompra.empresaId, c.empresaId), eq(documentosCompra.id, id))).for('update')
  if (!d || d.eliminadoEn || (soloMios && d.creadoPor !== c.usuarioId)) throw new NoSePuede(t('compras.noExiste'))
  return d
}

// ─── Borradores ───

/** Crea o cambia un borrador. Las bases y las cuotas son las del documento; el resto se calcula aquí. */
export const guardarGasto = (c: Contexto, id: string | null, d: DatosGasto) => conGastos(c, 'cambiar', async (tx, soloMios) => {
  const antes = id ? await bloquear(tx, c, id, soloMios) : null
  if (antes && antes.estado !== 'borrador') throw new NoSePuede(t('compras.yaConfirmado'))
  if (antes?.clase === 'desplazamiento') throw new NoSePuede(t('compras.noExiste'))
  return escribirGasto(tx, c, id, d, soloMios)
})

export async function escribirGasto(tx: Tx, c: Contexto, id: string | null, d: DatosGasto, soloMios = false) {
  if (d.contactoId && !await contactoDe(tx, c, d.contactoId)) throw new NoSePuede(t('compras.sinContacto'))
  await exigirRepartos(tx, c.empresaId, d.lineas.map((l) => l.reparto))
  // Quien solo accede a los suyos no elige persona: es él
  const empleadoId = d.pagadoMedio !== 'empleado' ? null : soloMios ? (await miEmpleado(tx, c)).id : d.empleadoId && (await empleadoDe(tx, c, d.empleadoId)).id
  const tarjetaId = d.pagadoMedio === 'tarjeta' && d.tarjetaId ? (await tarjetaDe(tx, c, d.tarjetaId)).id : null
  const impuestos = await impuestosDe(tx, d.fecha), retencionPct = (d.retencion && impuestos.get(d.retencion)?.porcentaje) || '0'
  const lineas = d.lineas.map((l) => {
    const ivaPct = impuestos.get(l.iva)?.porcentaje ?? '0'
    // Si el IVA lo declara la empresa no viene en el papel: siempre es el que sale de multiplicar
    return { ...l, ivaPct, cuota: d.regimen !== 'nacional' ? cuotaDe(l.base, ivaPct) : Number(ivaPct) ? l.cuota : 0n }
  })
  const cuotaRetencion = d.retencion ? d.cuotaRetencion : 0n, r = resumir(lineas, { regimen: d.regimen, cuotaRetencion })
  const { lineas: _, pagadoMedio, pagadoFecha, ...campos } = d
  void _
  const valores = { ...campos, empleadoId, tarjetaId, conDatos: d.clase === 'factura' || d.conDatos, retencionPct, cuotaRetencion, base: r.base, cuotaIva: r.cuotaIva, noDeducible: r.noDeducible, pagadoMedio, pagadoFecha: pagadoMedio && (pagadoFecha ?? d.fecha), actualizadoEn: new Date() }
  const [doc] = id
    ? await tx.update(documentosCompra).set(valores).where(eq(documentosCompra.id, id)).returning({ id: documentosCompra.id })
    : await tx.insert(documentosCompra).values({ empresaId: c.empresaId, creadoPor: c.usuarioId, ...valores }).returning({ id: documentosCompra.id })
  const suyas = id ? await tx.select({ id: lineasCompra.id }).from(lineasCompra).where(eq(lineasCompra.documentoId, id)).orderBy(asc(lineasCompra.orden)) : []
  const nuevas = lineas.map((l, orden) => ({ ...l, orden, empresaId: c.empresaId, documentoId: doc!.id }))
  for (const [i, l] of nuevas.slice(0, suyas.length).entries()) await tx.update(lineasCompra).set(l).where(eq(lineasCompra.id, suyas[i]!.id))
  if (nuevas.length > suyas.length) await tx.insert(lineasCompra).values(nuevas.slice(suyas.length))
  if (suyas.length > nuevas.length) await tx.delete(lineasCompra).where(inArray(lineasCompra.id, suyas.slice(nuevas.length).map((x) => x.id)))
  return doc!.id
}

export const papeleraGasto = (c: Contexto, id: string, dentro: boolean) => conGastos(c, 'cambiar', async (tx, soloMios) => {
  const r = await tx.update(documentosCompra).set({ eliminadoEn: dentro ? new Date() : null, actualizadoEn: new Date() })
    .where(and(eq(documentosCompra.empresaId, c.empresaId), eq(documentosCompra.id, id), eq(documentosCompra.estado, 'borrador'), soloMios ? eq(documentosCompra.creadoPor, c.usuarioId) : undefined)).returning({ id: documentosCompra.id })
  if (!r.length) throw new NoSePuede(t('compras.yaConfirmado'))
})

export const listarPapeleraGastos = (c: Contexto) => conGastos(c, 'ver', (tx, soloMios) =>
  tx.select({ id: documentosCompra.id, fecha: documentosCompra.fecha, total: documentosCompra.total, numero: documentosCompra.numero, proveedor: contactos.razonSocial }).from(documentosCompra)
    .leftJoin(contactos, eq(contactos.id, documentosCompra.contactoId)).where(and(eq(documentosCompra.empresaId, c.empresaId), isNotNull(documentosCompra.eliminadoEn), soloMios ? eq(documentosCompra.creadoPor, c.usuarioId) : undefined)).orderBy(desc(documentosCompra.eliminadoEn)).limit(100))

// ─── Avisos ───

export type Duplicado = { id: string; codigo: string | null; numero: string | null; fecha: string; total: bigint; motivo: MotivoDuplicado; /** Lo apuntó otra persona: quien solo ve los suyos no puede abrirlo. */ ajeno: boolean }

/** El mismo número sin contar guiones, barras, espacios ni mayúsculas. */
const limpio = (x: SQL | typeof documentosCompra.numero) => sql`regexp_replace(upper(${x}), '[^A-Z0-9]', '', 'g')`

/** Otros gastos que parecen el mismo: mismo archivo, mismo proveedor y número, o mismo proveedor, fecha e importe. */
async function duplicadosDe(tx: Tx, c: Contexto, d: Documento, soloMios: boolean): Promise<Duplicado[]> {
  const viaje = d.clase === 'desplazamiento', dias = sql`abs(${documentosCompra.fecha} - ${d.fecha}::date) <= 15`
  const mismo = viaje ? and(eq(documentosCompra.clase, d.clase), d.empleadoId ? eq(documentosCompra.empleadoId, d.empleadoId) : sql`false`)! : d.contactoId ? eq(documentosCompra.contactoId, d.contactoId) : and(isNull(documentosCompra.contactoId), ne(documentosCompra.clase, 'desplazamiento'))!
  const numero = d.numero && d.contactoId ? sql`${limpio(documentosCompra.numero)} = ${limpio(sql`${d.numero}::text`)} and ${limpio(sql`${d.numero}::text`)} <> ''` : sql`false`
  const archivo = sql`${documentosCompra.id} in (select otra.documento_id from lecturas_ocr suya join lecturas_ocr otra on otra.empresa_id = suya.empresa_id and otra.huella = suya.huella where suya.documento_id = ${d.id})`
  const importe = d.total ? and(eq(documentosCompra.fecha, d.fecha), eq(documentosCompra.total, d.total))! : sql`false`
  // El programa prepara el gasto que se repite y, además, llega la factura: los dos son el mismo
  const repetido = !d.contactoId ? sql`false` : d.recurrenteId ? and(isNull(documentosCompra.recurrenteId), dias)! : and(isNotNull(documentosCompra.recurrenteId), eq(documentosCompra.estado, 'borrador'), dias)!
  return (await tx.select({ id: documentosCompra.id, codigo: documentosCompra.codigo, numero: documentosCompra.numero, fecha: documentosCompra.fecha, total: documentosCompra.total, motivo: sql<MotivoDuplicado>`case when ${archivo} then 'archivo' when ${numero} then 'numero' when ${importe} then 'importe' else 'repetido' end`, ajeno: soloMios ? sql<boolean>`${documentosCompra.creadoPor} <> ${c.usuarioId}` : sql<boolean>`false` }).from(documentosCompra)
    .where(and(eq(documentosCompra.empresaId, c.empresaId), ne(documentosCompra.id, d.id), isNull(documentosCompra.eliminadoEn), or(archivo, and(mismo, or(numero, importe, repetido))))).orderBy(sql`case when ${archivo} then 0 when ${numero} then 1 when ${importe} then 2 else 3 end`, asc(documentosCompra.creadoEn)).limit(3))
}

function queFalta(d: Documento, lineas: Linea[], k: Contacto | null, nombres: Map<string, string>, impuestos: Map<string, Impuesto>, duplicados: Duplicado[], viaje: Tramo[], dia = hoy()) {
  const f: FaltaGasto[] = [], r = resumir(lineas, d), diferencia = d.total - r.total
  if (d.clase === 'desplazamiento') {
    if (!d.empleadoId) f.push('empleado')
    // Día, lugar y motivo: sin ellos, lo pagado tributa entero (artículo 9 del Reglamento del IRPF)
    if (!viaje.length) f.push('tramos')
    else if (viaje.some((x) => !x.importe || !x.lugar || !x.motivo)) f.push('tramoDatos')
    if (d.fecha > dia) f.push('fechaFutura')
    if (duplicados.length && !d.noDuplicado) f.push('duplicado')
    return { faltas: f, diferencia }
  }
  // Para deducir el IVA o declarar una retención hace falta saber de quién es la factura (artículo 97 de la Ley 37/1992)
  if (!k ? d.clase === 'factura' || r.deducible !== 0n || d.cuotaRetencion !== 0n : false) f.push('proveedor')
  if (k && !k.nif && (r.deducible !== 0n || d.cuotaRetencion !== 0n)) f.push('proveedorNif')
  if (d.clase === 'factura' && !d.numero) f.push('numero')
  if (!lineas.length) f.push('lineas')
  else if (lineas.some((l) => !nombres.has(l.cuenta) || !ADMITIDA.test(l.cuenta))) f.push('cuenta')
  if (!d.total) f.push('total')
  else if (lineas.length && diferencia) f.push('noCuadra')
  if (lineas.some((l) => !impuestos.has(l.iva)) || (d.retencion && !impuestos.has(d.retencion))) f.push('impuesto')
  if (k && d.regimen === 'intracomunitaria' && !(k.pais !== 'ES' && esUE(k.pais))) f.push('regimenUe')
  if (k && d.regimen === 'nacional' && r.cuotaIva && k.pais !== 'ES' && !k.nif?.startsWith('N')) f.push('regimenEspana')
  if (d.fecha > dia) f.push('fechaFutura')
  if (d.pagadoMedio === 'empleado' && !d.empleadoId) f.push('empleado')
  if (d.pagadoMedio === 'tarjeta' && !d.tarjetaId) f.push('tarjeta')
  if (d.pagadoFecha && d.pagadoFecha > dia) f.push('pagoFuturo')
  if (duplicados.length && !d.noDuplicado) f.push('duplicado')
  return { faltas: f, diferencia }
}

async function reunir(tx: Tx, c: Contexto, d: Documento, soloMios: boolean) {
  const empresa = await empresaDe(tx, c), lineas = await lineasDe(tx, d.id), contacto = await contactoDe(tx, c, d.contactoId)
  return { empresa, lineas, contacto, viaje: d.clase === 'desplazamiento' ? await tx.select().from(tramos).where(eq(tramos.documentoId, d.id)).orderBy(asc(tramos.orden)) : [], empleado: d.empleadoId ? await empleadoDe(tx, c, d.empleadoId) : null, nombres: await nombresDeCuentas(tx, empresa, lineas.map((l) => l.cuenta)), impuestos: await impuestosDe(tx, d.fecha), duplicados: d.estado === 'borrador' ? await duplicadosDe(tx, c, d, soloMios) : [] }
}

export type Gasto = NonNullable<Awaited<ReturnType<typeof obtenerGasto>>>
export const obtenerGasto = (c: Contexto, id: string) => conGastos(c, 'ver', async (tx, soloMios) => {
  const [d] = await tx.select().from(documentosCompra).where(and(eq(documentosCompra.empresaId, c.empresaId), eq(documentosCompra.id, id)))
  if (!d || (soloMios && d.creadoPor !== c.usuarioId)) return null
  const r = await reunir(tx, c, d, soloMios)
  const [lectura] = await tx.select({ nombre: lecturasOcr.nombre, tipo: lecturasOcr.tipo, estado: lecturasOcr.estado, modo: lecturasOcr.modo, proveedor: lecturasOcr.proveedor, dudas: lecturasOcr.dudas }).from(lecturasOcr).where(eq(lecturasOcr.documentoId, id))
  const lista = await tx.select().from(pagos).where(eq(pagos.documentoId, id)).orderBy(asc(pagos.fecha), asc(pagos.creadoEn))
  const [repite] = await tx.select({ id: gastosRecurrentes.id }).from(gastosRecurrentes).where(and(eq(gastosRecurrentes.empresaId, c.empresaId), isNull(gastosRecurrentes.eliminadoEn), or(eq(gastosRecurrentes.modeloId, id), d.recurrenteId ? eq(gastosRecurrentes.id, d.recurrenteId) : undefined))).limit(1)
  const pagado = d.clase === 'desplazamiento' && d.estado === 'confirmado' ? d.total : sumar(lista.filter((x) => !x.anuladoEn).map((x) => x.importe))
  const { rows: [quien] } = await tx.execute<{ nombre: string | null }>(sql`select nombre from usuarios where id = ${d.creadoPor}`)
  return {
    ...d, lectura: lectura ?? null, lineas: r.lineas.map((l) => ({ ...l, nombreCuenta: r.nombres.get(l.cuenta) ?? '', ivaNombre: r.impuestos.get(l.iva)?.nombre ?? '' })), contacto: r.contacto, tramos: r.viaje, seRepite: !!repite, empleado: r.empleado && { id: r.empleado.id, nombre: r.empleado.nombre }, autor: quien?.nombre ?? '',
    proveedor: d.proveedor ?? (r.contacto && datosContacto(r.contacto)), pagos: lista, pagado, pendiente: d.estado === 'confirmado' ? d.total - pagado : 0n,
    duplicados: r.duplicados, ...(d.estado === 'borrador' ? queFalta(d, r.lineas, r.contacto, r.nombres, r.impuestos, r.duplicados, r.viaje) : { faltas: [] as FaltaGasto[], diferencia: 0n }),
  }
})

// ─── Confirmar ───

/** Número, copia de los datos, asiento y, si ya estaba pagado, su pago. O se guarda todo, o nada. */
export const confirmarGasto = (c: Contexto, id: string) => conGastos(c, 'cambiar', async (tx, soloMios) => {
  const d = await bloquear(tx, c, id, soloMios)
  if (d.estado !== 'borrador') throw new NoSePuede(t('compras.yaConfirmado'))
  // Dos gastos del mismo proveedor a la vez: el segundo espera, y así ve al primero como duplicado
  if (d.contactoId) await tx.select({ id: contactos.id }).from(contactos).where(eq(contactos.id, d.contactoId)).for('update')
  const r = await reunir(tx, c, d, soloMios), { faltas: [falta], diferencia } = queFalta(d, r.lineas, r.contacto, r.nombres, r.impuestos, r.duplicados, r.viaje)
  if (falta) throw new NoSePuede(textoFaltaGasto(falta, { diferencia }))
  await asegurarCuentas(tx, r.empresa, r.nombres)
  const anio = Number(d.fecha.slice(0, 4))
  const codigo = d.codigo ?? `G${String(anio).slice(2)}-${String(await siguiente(tx, c.empresaId, 'gasto', anio)).padStart(4, '0')}`
  const raiz = raizProveedor(principal(r.lineas)!.cuenta, !!d.vence && d.vence > sumarMeses(d.fecha, 12))
  const viaje = d.clase === 'desplazamiento'
  const proveedor = viaje ? await cuentaDeEmpleado(tx, r.empresa, r.empleado!) : await cuentaDeProveedor(tx, r.empresa, r.contacto, raiz), general = (x: string) => cuentaGeneral(tx, r.empresa, x)
  const apuntes = asientoGasto({ ...d, lineas: r.lineas }, {
    proveedor, soportado: await general(RAIZ.soportado), repercutido: d.regimen === 'nacional' ? '' : await general(RAIZ.iva), retenciones: d.cuotaRetencion ? await general(RAIZ.practicadas) : '',
  })
  const quien = viaje ? r.empleado!.nombre : r.contacto?.razonSocial ?? t('compras.sinProveedor')
  const asientoId = await crearAsiento(tx, c.empresaId, { fecha: d.fecha, tipo: 'gasto', concepto: `${codigo} · ${quien}${d.numero ? ` · ${d.numero}` : ''}`, compraId: id, apuntes })
  if (r.contacto && !r.contacto.esProveedor) await tx.update(contactos).set({ esProveedor: true }).where(eq(contactos.id, r.contacto.id))
  await tx.update(documentosCompra).set({ estado: 'confirmado', codigo, proveedor: r.contacto && datosContacto(r.contacto), cuentaProveedor: proveedor, asientoId, confirmadoEn: new Date(), actualizadoEn: new Date() }).where(eq(documentosCompra.id, id))
  if (d.pagadoMedio) await moverDinero(tx, c, r.empresa, { ...d, codigo, cuentaProveedor: proveedor }, quien, { fecha: d.pagadoFecha!, importe: d.total, medio: d.pagadoMedio, tarjetaId: d.tarjetaId }, r.empleado)
  return { codigo }
})

/** Vuelve a borrador para corregirlo. El asiento no se borra: se compensa con el contrario, en su misma fecha, y al confirmar se hace otro. */
export const reabrirGasto = (c: Contexto, id: string) => conGastos(c, 'cambiar', async (tx, soloMios) => {
  const d = await bloquear(tx, c, id, soloMios)
  if (d.estado !== 'confirmado') throw new NoSePuede(t('compras.noConfirmado'))
  const [bien] = await tx.select({ nombre: activos.nombre }).from(activos).where(and(eq(activos.empresaId, c.empresaId), eq(activos.compraId, id), isNull(activos.eliminadoEn))).limit(1)
  if (bien) throw new NoSePuede(t('activos.antesFicha', { nombre: bien.nombre }))
  const vivos = await tx.select().from(pagos).where(and(eq(pagos.documentoId, id), isNull(pagos.anuladoEn)))
  // El pago que se apuntó al confirmar se deshace también, y volverá a hacerse. Los demás los anula antes la persona
  const suyo = d.pagadoMedio && vivos.length === 1 && vivos[0]!.importe === d.total && vivos[0]!.medio === d.pagadoMedio && vivos[0]!.fecha === d.pagadoFecha
  if (vivos.length && !suyo) throw new NoSePuede(t('compras.antesPagos'))
  for (const p of vivos) await deshacerPago(tx, c, d, p, p.fecha)
  await crearAsiento(tx, c.empresaId, { fecha: d.fecha, tipo: 'anulacion_gasto', concepto: t('porqueGasto.conceptoAnulacion', { codigo: d.codigo!, proveedor: d.clase === 'desplazamiento' ? (await empleadoDe(tx, c, d.empleadoId!)).nombre : nombreDe(d) }), compraId: id, apuntes: await alReves(tx, d.asientoId!) })
  await tx.update(documentosCompra).set({ estado: 'borrador', asientoId: null, confirmadoEn: null, cuentaProveedor: null, proveedor: null, actualizadoEn: new Date() }).where(eq(documentosCompra.id, id))
  // Lo que ya se le ha devuelto no puede volver a tocarlo por su cuenta
  if (soloMios && d.empleadoId && await saldoDe(tx, d.empleadoId) < 0n) throw new NoSePuede(t('compras.yaDevuelto'))
})

// ─── Pagos ───

const nombreDe = (d: Pick<Documento, 'proveedor'>) => d.proveedor?.razonSocial ?? t('compras.sinProveedor')
type Movimiento = { fecha: string; importe: bigint; medio: MedioCobro | 'tarjeta'; tarjetaId?: string | null }

/** Guarda un pago, o el dinero que devuelve el proveedor si el importe es negativo, con su asiento. */
async function moverDinero(tx: Tx, c: Contexto, empresa: typeof empresas.$inferSelect, d: Pick<Documento, 'id' | 'codigo' | 'cuentaProveedor'>, quien: string, x: Omit<Movimiento, 'medio'> & { medio: MedioPago }, empleado: typeof empleados.$inferSelect | null = null) {
  const sale = x.medio === 'empleado' ? await cuentaDeEmpleado(tx, empresa, empleado!) : x.medio === 'tarjeta' ? (await tarjetaDe(tx, c, x.tarjetaId!)).cuenta : await cuentaGeneral(tx, empresa, raizMedio(x.medio))
  const asientoId = await crearAsiento(tx, c.empresaId, {
    fecha: x.fecha, tipo: (x.importe < 0n ? 'devolucion_gasto' : 'pago') satisfies TipoAsiento, concepto: t(x.importe < 0n ? 'porqueGasto.conceptoDevolucion' : 'porqueGasto.conceptoPago', { codigo: d.codigo!, proveedor: quien }), compraId: d.id,
    apuntes: asientoPago(x.importe, { tesoreria: sale, proveedor: d.cuentaProveedor! }),
  })
  await tx.insert(pagos).values({ empresaId: c.empresaId, documentoId: d.id, ...x, asientoId })
}

/** El importe llega siempre en positivo. En un abono, lo que se registra es dinero que entra. */
export const registrarPago = (c: Contexto, id: string, x: Movimiento) => conPermiso(c, 'gastos', 'cambiar', async (tx) => {
  const d = await bloquear(tx, c, id, false)
  if (d.estado !== 'confirmado') throw new NoSePuede(t('pagos.sinConfirmar'))
  const { rows: [r] } = await tx.execute<{ pendiente: string }>(sql`select pendiente from compras_resumen where id = ${id}`)
  const pendiente = BigInt(r!.pendiente), queda = pendiente < 0n ? -pendiente : pendiente
  if (!queda) throw new NoSePuede(t('pagos.yaPagado'))
  if (x.importe > queda) throw new NoSePuede(t('pagos.demasiado', { pendiente: euros(queda) }), 'importe')
  if (x.fecha > hoy()) throw new NoSePuede(t('pagos.fechaFutura'), 'fecha')
  await moverDinero(tx, c, await empresaDe(tx, c), d, nombreDe(d), { ...x, importe: pendiente < 0n ? -x.importe : x.importe })
  return { queda: queda - x.importe }
})

async function deshacerPago(tx: Tx, c: Contexto, d: Documento, p: typeof pagos.$inferSelect, fecha: string) {
  await exigirMesAbierto(tx, c.empresaId, p.fecha)
  const asientoAnulacionId = await crearAsiento(tx, c.empresaId, { fecha, tipo: 'anulacion_pago', concepto: t('porqueGasto.conceptoAnulacionPago', { codigo: d.codigo!, proveedor: nombreDe(d) }), compraId: d.id, apuntes: await alReves(tx, p.asientoId) })
  await tx.update(pagos).set({ anuladoEn: new Date(), asientoAnulacionId }).where(eq(pagos.id, p.id))
}

export const anularPago = (c: Contexto, pagoId: string) => conPermiso(c, 'gastos', 'cambiar', async (tx) => {
  const [p] = await tx.select().from(pagos).where(and(eq(pagos.empresaId, c.empresaId), eq(pagos.id, pagoId)))
  if (!p) throw new NoSePuede(t('pagos.noExiste'))
  // Se bloquea el gasto, como al pagar, y se vuelve a leer el pago por si alguien se ha adelantado
  const d = await bloquear(tx, c, p.documentoId, false)
  const [actual] = await tx.select({ anuladoEn: pagos.anuladoEn }).from(pagos).where(eq(pagos.id, pagoId))
  if (actual!.anuladoEn) throw new NoSePuede(t('pagos.yaAnulado'))
  await deshacerPago(tx, c, d, p, hoy())
})

// ─── Ayudas para rellenar ───

export const buscarProveedores = (c: Contexto, q: string) => conGastos(c, 'cambiar', async (tx) => {
  const x = q.trim().replace(/[\\%_]/g, '\\$&')
  return tx.select({ id: contactos.id, nombre: contactos.razonSocial, nif: contactos.nif }).from(contactos)
    .where(and(eq(contactos.empresaId, c.empresaId), isNull(contactos.eliminadoEn), x ? sql`(sin_tildes(${contactos.razonSocial}) like '%' || sin_tildes(${x}) || '%' or sin_tildes(coalesce(${contactos.nombreComercial}, '')) like '%' || sin_tildes(${x}) || '%' or ${contactos.nif} like upper(${x}) || '%')` : undefined))
    .orderBy(desc(contactos.esProveedor), asc(sql`sin_tildes(${contactos.razonSocial})`)).limit(8)
})

/** Un empleado puede dar de alta al proveedor de su gasto, aunque no vea los contactos de la empresa. */
export const crearProveedor = (c: Contexto, d: DatosContacto) => conGastos(c, 'cambiar', async (tx) => {
  if (d.nif) {
    const [otro] = await tx.select({ id: contactos.id }).from(contactos).where(and(eq(contactos.empresaId, c.empresaId), eq(contactos.nif, d.nif), isNull(contactos.eliminadoEn))).limit(1)
    if (otro) return otro.id
  }
  return (await tx.insert(contactos).values({ empresaId: c.empresaId, ...d, esCliente: false, esProveedor: true, tarifaId: null }).returning({ id: contactos.id }))[0]!.id
})

export type Habitual = { cuenta: string; nombreCuenta: string; iva: string; deduciblePct: string; retencion: string | null; regimen: Regimen }
/** Lo que se eligió en su último gasto confirmado: así, corregirlo una vez basta para que lo aprenda. */
export async function habitualDe(tx: Tx, c: Contexto, contactoId: string): Promise<Habitual | null> {
  const [d] = await tx.select().from(documentosCompra).where(and(eq(documentosCompra.empresaId, c.empresaId), eq(documentosCompra.contactoId, contactoId), eq(documentosCompra.estado, 'confirmado'))).orderBy(desc(documentosCompra.confirmadoEn)).limit(1)
  const l = d && principal(await lineasDe(tx, d.id))
  if (!l) return null
  return { cuenta: l.cuenta, nombreCuenta: (await nombresDeCuentas(tx, await empresaDe(tx, c), [l.cuenta])).get(l.cuenta) ?? '', iva: l.iva, deduciblePct: new D(l.deduciblePct).toString(), retencion: d.retencion, regimen: d.regimen }
}

export type ProveedorElegido = NonNullable<Awaited<ReturnType<typeof datosProveedor>>>
export const datosProveedor = (c: Contexto, id: string) => conGastos(c, 'cambiar', async (tx) => {
  const k = await contactoDe(tx, c, id)
  if (!k) return null
  const habitual = await habitualDe(tx, c, id), zona = zonaCliente(k.pais, k.codigoPostal)
  return {
    id: k.id, nombre: k.razonSocial, nif: k.nif, dias: k.diasVencimiento, retencion: habitual ? habitual.retencion : k.esCliente ? null : k.retencion, habitual,
    regimen: habitual?.regimen ?? (zona === 'ue' ? 'intracomunitaria' : zona === 'fuera' ? 'inversion' : 'nacional') as Regimen,
  }
})

/** Cuentas donde puede ir un gasto: las que ya usa la empresa y las del cuadro oficial, buscables con palabras corrientes. */
export const buscarCuentasGasto = (c: Contexto, q: string) => conGastos(c, 'cambiar', async (tx) => {
  const e = await empresaDe(tx, c)
  const { rows: usadas } = await tx.execute<{ cuenta: string; n: number }>(sql`select cuenta, count(*)::int as n from lineas_compra where empresa_id = ${c.empresaId} and cuenta <> '' group by cuenta`)
  const usos = new Map(usadas.map((x) => [x.cuenta, x.n]))
  const oficiales = (await tx.select({ codigo: planCuentas.codigo, nombre: planCuentas.nombre }).from(planCuentas).where(and(eq(planCuentas.plan, e.plan), sql`length(${planCuentas.codigo}) >= 3`))).filter((x) => ADMITIDA.test(x.codigo))
  const todas = new Map<string, OpcionCuenta>(oficiales.map((x) => { const codigo = subcuenta(x.codigo, e.longitudCuenta); return [codigo, { codigo, nombre: x.nombre, raiz: x.codigo, usos: usos.get(codigo) ?? 0 }] }))
  for (const x of await tx.select({ codigo: cuentas.codigo, nombre: cuentas.nombre }).from(cuentas).where(and(eq(cuentas.empresaId, c.empresaId), eq(cuentas.activa, true), sql`left(${cuentas.codigo}, 1) in ('2', '4', '5', '6')`))) {
    if (ADMITIDA.test(x.codigo)) todas.set(x.codigo, { ...todas.get(x.codigo), codigo: x.codigo, nombre: x.nombre, usos: usos.get(x.codigo) ?? 0 })
  }
  if (e.tipo === 'autonomo') { const codigo = cuentaAutonomo(e); todas.set(codigo, { codigo, nombre: t('libros.cuotaAutonomo'), usos: usos.get(codigo) ?? 0, ...todas.get(codigo), raiz: '642a' }) }
  return buscarCuentas([...todas.values()], q).map(({ codigo, nombre }) => ({ id: codigo, codigo, nombre }))
})

/** Los tipos de IVA y retención que se ofrecen en un gasto, con sus fechas. */
export const impuestosCompra = (c: Contexto) => conGastos(c, 'ver', async (tx) => (await tx.select().from(tiposImpuesto).orderBy(asc(tiposImpuesto.orden)))
  .filter((x) => x.clase === 'retencion' || (IVAS_COMPRA as readonly string[]).includes(x.clave)).map(({ clave, clase, nombre, porcentaje, desde, hasta }) => ({ clave, clase, nombre: clave === 'exenta20' ? t('compras.sinIva') : nombre, porcentaje, desde, hasta })))

// ─── Listado y resumen ───

export const ORDENES = ['fecha', 'codigo', 'proveedor', 'total', 'pendiente', 'vence'] as const
export type FiltroGastos = { q?: string; situacion?: SituacionCompra; clase?: ClaseCompra; desde?: string; hasta?: string; contactoId?: string; orden?: (typeof ORDENES)[number]; sentido?: 'asc' | 'desc'; pagina?: number }
type Cifras = 'base' | 'total' | 'pagado' | 'pendiente'
export type FilaGasto = { id: string; clase: ClaseCompra; estado: 'borrador' | 'confirmado'; codigo: string | null; numero: string | null; fecha: string; vence: string | null; proveedor: string | null; contactoId: string | null } & Record<Cifras, bigint>

const SITUACION = (s: SituacionCompra, dia: string) => ({
  borrador: sql`estado = 'borrador'`, pagada: sql`estado = 'confirmado' and pendiente = 0 and clase <> 'desplazamiento'`, en_cuenta: sql`estado = 'confirmado' and clase = 'desplazamiento'`, vencida: sql`pendiente > 0 and vence < ${dia}`, a_favor: sql`pendiente < 0`,
  parcial: sql`pendiente > 0 and pagado > 0 and (vence is null or vence >= ${dia})`, pendiente: sql`pendiente > 0 and pagado = 0 and (vence is null or vence >= ${dia})`,
})[s]

export const listarGastos = (c: Contexto, f: FiltroGastos, porPagina = POR_PAGINA) => conGastos(c, 'ver', async (tx, soloMios) => {
  const q = f.q?.trim().replace(/[\\%_]/g, '\\$&')
  const parecido = (campo: string) => sql`sin_tildes(coalesce(${sql.raw(campo)}, '')) like '%' || sin_tildes(${q}) || '%'`
  const donde = sql.join([
    sql`empresa_id = ${c.empresaId}`, ...(soloMios ? [sql`creado_por = ${c.usuarioId}`] : []),
    ...(q ? [sql`(${parecido('codigo')} or ${parecido('numero')} or ${parecido('proveedor')})`] : []),
    ...(f.situacion ? [SITUACION(f.situacion, hoy())] : []), ...(f.clase ? [sql`clase = ${f.clase}`] : []), ...(f.contactoId ? [sql`contacto_id = ${f.contactoId}`] : []),
    ...(f.desde ? [sql`fecha >= ${f.desde}`] : []), ...(f.hasta ? [sql`fecha <= ${f.hasta}`] : []),
  ], sql` and `)
  const orden = f.orden && ORDENES.includes(f.orden) ? sql`${sql.raw(f.orden === 'proveedor' ? 'sin_tildes(proveedor)' : f.orden)} ${sql.raw(f.sentido === 'asc' ? 'asc nulls first' : 'desc nulls last')},` : sql``
  const { rows } = await tx.execute<Omit<FilaGasto, Cifras> & Record<Cifras, string>>(sql`select id, clase, estado, codigo, numero, fecha, vence, proveedor, contacto_id as "contactoId", base, total, pagado, pendiente from compras_resumen
    where ${donde} order by ${orden} fecha desc, creado_en desc, id limit ${porPagina} offset ${((f.pagina ?? 1) - 1) * porPagina}`)
  const { rows: [n] } = await tx.execute<{ n: number; total: string; pendiente: string }>(sql`select count(*)::int as n, coalesce(sum(total) filter (where estado = 'confirmado'), 0) as total, coalesce(sum(pendiente), 0) as pendiente from compras_resumen where ${donde}`)
  return { filas: rows.map((r): FilaGasto => ({ ...r, base: BigInt(r.base), total: BigInt(r.total), pagado: BigInt(r.pagado), pendiente: BigInt(r.pendiente) })), cuantos: n!.n, total: BigInt(n!.total), pendiente: BigInt(n!.pendiente) }
})

/** Para Inicio: lo que hay que pagar pronto, lo que ya ha vencido y lo que espera que alguien lo confirme. */
export const resumenGastos = (c: Contexto, dia = hoy()) => conGastos(c, 'ver', async (tx, soloMios) => {
  const suyos = sql`empresa_id = ${c.empresaId} ${soloMios ? sql`and creado_por = ${c.usuarioId}` : sql``}`
  const lista = async (cuales: SQL, orden: SQL) => (await tx.execute<{ id: string; codigo: string | null; proveedor: string | null; fecha: string; vence: string | null; total: string; pendiente: string }>(sql`
    select id, codigo, proveedor, fecha, vence, total, pendiente from compras_resumen where ${suyos} and ${cuales} order by ${orden} limit 5`)).rows.map((x) => ({ ...x, total: BigInt(x.total), pendiente: BigInt(x.pendiente) }))
  const { rows: [r] } = await tx.execute<{ hay: number; porConfirmar: number; pendiente: string; vencidos: number }>(sql`select count(*)::int as hay, (count(*) filter (where estado = 'borrador'))::int as "porConfirmar", coalesce(sum(pendiente) filter (where pendiente > 0), 0) as pendiente, (count(*) filter (where pendiente > 0 and vence < ${dia}))::int as vencidos from compras_resumen where ${suyos}`)
  return { ...r!, pendiente: BigInt(r!.pendiente), proximos: await lista(sql`pendiente > 0`, sql`vence nulls last, fecha`), borradores: await lista(sql`estado = 'borrador'`, sql`creado_en desc`) }
})
