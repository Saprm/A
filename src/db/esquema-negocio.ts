import { sql } from 'drizzle-orm'
import {
  bigint, bigserial, boolean, check, date, foreignKey, index, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core'
import { CLASES_FACTURA, CLASES_SERIE, FORMAS_PAGO, MEDIOS_COBRO, MOTIVOS, TIPOS_CONTACTO, TIPOS_DESCUENTO, TIPOS_LINEA, TIPOS_PRODUCTO } from '../modulos/ventas/tipos'
import type { Fiscal, GrupoIva } from '../modulos/ventas/tipos'
import { TIPOS_CAMPO, type Entrega } from '../modulos/contactos/tipos'
import { CANALES, CLASES_ENVIO } from '../modulos/envios/tipos'
import type { ApuntePlantilla, ImpuestoGuardado } from '../modulos/contabilidad/tipos'
import { TIPOS_ACTIVO } from '../modulos/activos/tipos'
import type { Reparto } from '../modulos/etiquetas/tipos'
import { CLASES_PRESTAMO } from '../modulos/prestamos/tipos'
import { AVANCES, CLASES_PREVIO, ESTADOS_PREVIO } from '../modulos/previos/tipos'
import { MODOS_LECTURA, TIPOS_ARCHIVO, type Duda, type ProveedorLeido } from '../modulos/escaner/tipos'
import { CADENCIAS, CLASES_COMPRA, MEDIOS_PAGO, TIPOS_EMPLEADO, TIPOS_TRAMO, REGIMENES } from '../modulos/compras/tipos'
import { empresas, usuarios } from './esquema'

const lista = (valores: readonly string[]) => sql.raw(valores.map((v) => `'${v}'`).join(', '))
const momento = (n: string) => timestamp(n, { withTimezone: true })
const id = () => uuid('id').primaryKey().defaultRandom()
const empresaId = () => uuid('empresa_id').notNull().references(() => empresas.id)
const creadoEn = () => momento('creado_en').notNull().defaultNow()
const actualizadoEn = () => momento('actualizado_en').notNull().defaultNow()
const eliminadoEn = () => momento('eliminado_en')
/** Importes finales: siempre céntimos enteros. */
const centimos = (n: string) => bigint(n, { mode: 'bigint' })
const decimal = (n: string) => numeric(n, { precision: 18, scale: 6 })
const porcentaje = (n: string) => numeric(n, { precision: 7, scale: 4 })
/** Etiquetas de una línea o de un apunte, con su parte. */
const reparto = () => jsonb('reparto').$type<Reparto>().notNull().default([])

// ─── Tablas oficiales, comunes a todas las empresas ───

/** Tipos con fecha de inicio y fin: un documento usa los vigentes en su fecha. */
export const tiposImpuesto = pgTable('tipos_impuesto', {
  clave: text('clave').notNull(),
  desde: date('desde').notNull(),
  hasta: date('hasta'),
  clase: text('clase', { enum: ['iva', 'retencion'] }).notNull(),
  nombre: text('nombre').notNull(),
  porcentaje: porcentaje('porcentaje').notNull(),
  /** Frase que la ley pide escribir en la factura, si la hay. */
  mencion: text('mencion'),
  /** Recargo de equivalencia que acompaña a ese IVA. Solo en productos y a comercios minoristas. */
  recargo: porcentaje('recargo'),
  /** Claves de la Orden HAC/1177/2024: S1 y S2 sujeta, N2 no sujeta, E1 a E6 exenta. */
  calificacion: text('calificacion'),
  /** Lo que tiene que cumplir el cliente para poder usarlo. */
  exige: text('exige', { enum: ['nif_iva', 'fuera_ue', 'nif'] }),
  /** Si solo vale para productos o para servicios. */
  solo: text('solo', { enum: TIPOS_PRODUCTO }),
  orden: integer('orden').notNull(),
  fuente: text('fuente').notNull(),
}, (t) => [primaryKey({ columns: [t.clave, t.desde] })])

export const planCuentas = pgTable('plan_cuentas', {
  plan: text('plan', { enum: ['pymes', 'normal'] }).notNull(),
  codigo: text('codigo').notNull(),
  nombre: text('nombre').notNull(),
}, (t) => [primaryKey({ columns: [t.plan, t.codigo] })])

// ─── Contactos y productos ───

export const contactos = pgTable('contactos', {
  id: id(),
  empresaId: empresaId(),
  esCliente: boolean('es_cliente').notNull().default(true),
  esProveedor: boolean('es_proveedor').notNull().default(false),
  tipo: text('tipo', { enum: TIPOS_CONTACTO }).notNull(),
  razonSocial: text('razon_social').notNull(),
  nombreComercial: text('nombre_comercial'),
  nif: text('nif'),
  /** Código de dos letras (ISO 3166). Fuera de España, el NIF es el de su país. */
  pais: text('pais').notNull().default('ES'),
  /** Comercio minorista en recargo de equivalencia. */
  recargo: boolean('recargo').notNull().default(false),
  direccion: text('direccion'),
  codigoPostal: text('codigo_postal'),
  municipio: text('municipio'),
  provincia: text('provincia'),
  email: text('email'),
  telefono: text('telefono'),
  formaPago: text('forma_pago', { enum: FORMAS_PAGO }).notNull().default('transferencia'),
  diasVencimiento: integer('dias_vencimiento').notNull().default(0),
  iban: text('iban'),
  retencion: text('retencion'),
  tarifaId: uuid('tarifa_id'),
  etiquetas: text('etiquetas').array().notNull().default(sql`'{}'::text[]`),
  notas: text('notas'),
  /** Subcuenta propia (43000001). Se crea con su primera factura. */
  cuentaCliente: text('cuenta_cliente'),
  /** Como proveedor: 40000001 si vende mercancía, 41000001 si presta servicios. Se crea con su primer gasto. */
  cuentaProveedor: text('cuenta_proveedor'),
  /** Si además vende bienes que duran años, como una máquina: 52300001. */
  cuentaInmovilizado: text('cuenta_inmovilizado'),
  /** Lo escrito en los campos inventados por la empresa, por el id de cada campo. */
  campos: jsonb('campos').$type<Record<string, string>>().notNull().default({}),
  /** Última respuesta del registro europeo VIES, y para qué número fue. */
  viesNif: text('vies_nif'),
  viesValido: boolean('vies_valido'),
  viesNombre: text('vies_nombre'),
  viesEn: momento('vies_en'),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
  eliminadoEn: eliminadoEn(),
}, (t) => [
  unique('contactos_de_empresa').on(t.empresaId, t.id),
  unique('contactos_cuenta_cliente').on(t.empresaId, t.cuentaCliente),
  unique('contactos_cuenta_proveedor').on(t.empresaId, t.cuentaProveedor),
  unique('contactos_cuenta_inmovilizado').on(t.empresaId, t.cuentaInmovilizado),
  foreignKey({ name: 'contactos_tarifa', columns: [t.empresaId, t.tarifaId], foreignColumns: [tarifas.empresaId, tarifas.id] }),
  index('contactos_nif').on(t.empresaId, t.nif),
  index('contactos_nombre').on(t.empresaId, t.razonSocial),
  check('contactos_tipo', sql`${t.tipo} in (${lista(TIPOS_CONTACTO)})`),
  check('contactos_uso', sql`${t.esCliente} or ${t.esProveedor}`),
  check('contactos_pais', sql`${t.pais} ~ '^[A-Z]{2}$'`),
  check('contactos_dias', sql`${t.diasVencimiento} between 0 and 365`),
])

/** Con quién se habla en cada contacto. */
export const personas = pgTable('personas', {
  id: id(),
  empresaId: empresaId(),
  contactoId: uuid('contacto_id').notNull(),
  nombre: text('nombre').notNull(),
  cargo: text('cargo'),
  email: text('email'),
  telefono: text('telefono'),
  /** Sale ya puesta al enviar facturas y presupuestos. */
  recibe: boolean('recibe').notNull().default(false),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
}, (t) => [
  index('personas_contacto').on(t.empresaId, t.contactoId),
  foreignKey({ name: 'personas_de_contacto', columns: [t.empresaId, t.contactoId], foreignColumns: [contactos.empresaId, contactos.id] }),
])

/** Otros sitios del contacto, además de su domicilio fiscal: donde se entrega un pedido o un albarán. */
export const direcciones = pgTable('direcciones', {
  id: id(),
  empresaId: empresaId(),
  contactoId: uuid('contacto_id').notNull(),
  nombre: text('nombre').notNull(),
  direccion: text('direccion').notNull(),
  codigoPostal: text('codigo_postal'),
  municipio: text('municipio').notNull(),
  provincia: text('provincia'),
  pais: text('pais').notNull().default('ES'),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
}, (t) => [
  index('direcciones_contacto').on(t.empresaId, t.contactoId),
  foreignKey({ name: 'direcciones_de_contacto', columns: [t.empresaId, t.contactoId], foreignColumns: [contactos.empresaId, contactos.id] }),
  check('direcciones_pais', sql`${t.pais} ~ '^[A-Z]{2}$'`),
])

/** Campos que la empresa inventa para la ficha de sus contactos. */
export const camposPropios = pgTable('campos_propios', {
  id: id(),
  empresaId: empresaId(),
  nombre: text('nombre').notNull(),
  tipo: text('tipo', { enum: TIPOS_CAMPO }).notNull(),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
}, (t) => [unique('campos_nombre').on(t.empresaId, t.nombre), check('campos_tipo', sql`${t.tipo} in (${lista(TIPOS_CAMPO)})`)])

/** Archivos de un contacto. El contenido está en la carpeta de datos. */
export const adjuntos = pgTable('adjuntos', {
  id: id(),
  empresaId: empresaId(),
  contactoId: uuid('contacto_id').notNull(),
  nombre: text('nombre').notNull(),
  bytes: integer('bytes').notNull(),
  /** SHA-256 del contenido, para saber si el archivo se ha estropeado. */
  huella: text('huella').notNull(),
  creadoEn: creadoEn(),
  /** Con fecha, está en la papelera. */
  eliminadoEn: eliminadoEn(),
}, (t) => [
  index('adjuntos_contacto').on(t.empresaId, t.contactoId),
  foreignKey({ name: 'adjuntos_de_contacto', columns: [t.empresaId, t.contactoId], foreignColumns: [contactos.empresaId, contactos.id] }),
])

export const productos = pgTable('productos', {
  id: id(),
  empresaId: empresaId(),
  tipo: text('tipo', { enum: TIPOS_PRODUCTO }).notNull(),
  referencia: text('referencia'),
  nombre: text('nombre').notNull(),
  descripcion: text('descripcion'),
  precio: decimal('precio').notNull(),
  iva: text('iva').notNull(),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
  eliminadoEn: eliminadoEn(),
}, (t) => [
  unique('productos_de_empresa').on(t.empresaId, t.id),
  index('productos_nombre').on(t.empresaId, t.nombre),
  check('productos_tipo', sql`${t.tipo} in (${lista(TIPOS_PRODUCTO)})`),
])

/** Precios para algunos clientes: un descuento sobre el catálogo y, si hace falta, precios propios de ciertos productos. */
export const tarifas = pgTable('tarifas', {
  id: id(),
  empresaId: empresaId(),
  nombre: text('nombre').notNull(),
  descuento: porcentaje('descuento').notNull().default('0'),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
  eliminadoEn: eliminadoEn(),
}, (t) => [unique('tarifas_de_empresa').on(t.empresaId, t.id), check('tarifas_descuento', sql`${t.descuento} between 0 and 100`)])

export const preciosTarifa = pgTable('precios_tarifa', {
  id: id(),
  empresaId: empresaId(),
  tarifaId: uuid('tarifa_id').notNull(),
  productoId: uuid('producto_id').notNull(),
  precio: decimal('precio').notNull(),
}, (t) => [
  unique('precios_uno').on(t.empresaId, t.tarifaId, t.productoId),
  foreignKey({ name: 'precios_de_tarifa', columns: [t.empresaId, t.tarifaId], foreignColumns: [tarifas.empresaId, tarifas.id] }),
  foreignKey({ name: 'precios_de_producto', columns: [t.empresaId, t.productoId], foreignColumns: [productos.empresaId, productos.id] }),
])

// ─── Contabilidad ───

/** Subcuentas en uso. El cuadro oficial está en plan_cuentas. */
export const cuentas = pgTable('cuentas', {
  empresaId: empresaId(),
  codigo: text('codigo').notNull(),
  nombre: text('nombre').notNull(),
  activa: boolean('activa').notNull().default(true),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
}, (t) => [primaryKey({ columns: [t.empresaId, t.codigo] }), check('cuentas_codigo', sql`${t.codigo} ~ '^[1-9][0-9]{3,11}$'`)])

/** Último número usado de cada serie, de asientos y de subcuentas. */
export const contadores = pgTable('contadores', {
  empresaId: empresaId(),
  clave: text('clave').notNull(),
  anio: integer('anio').notNull(),
  ultimo: integer('ultimo').notNull(),
}, (t) => [primaryKey({ columns: [t.empresaId, t.clave, t.anio] })])

export const TIPOS_ASIENTO = ['factura_emitida', 'cobro', 'anulacion_cobro', 'rectificativa', 'devolucion', 'gasto', 'anulacion_gasto', 'pago', 'anulacion_pago', 'devolucion_gasto', 'reembolso', 'anulacion_reembolso', 'manual', 'apertura', 'amortizacion', 'venta_activo', 'baja_activo', 'anulacion_activo', 'prestamo', 'cuota', 'poliza', 'reclasificacion', 'anulacion_prestamo', 'liquidacion_iva', 'existencias', 'impuesto', 'titular', 'regularizacion', 'cierre', 'reapertura', 'cambio_modo'] as const
/** Se hacen al cerrar el año o al cambiar de modo. No nacen de ningún documento, y deshacer uno es otro de su misma clase. */
export const ASIENTOS_CIERRE = ['liquidacion_iva', 'existencias', 'impuesto', 'titular', 'regularizacion', 'cierre', 'reapertura', 'cambio_modo'] as const satisfies readonly (typeof TIPOS_ASIENTO)[number][]
export type TipoAsiento = (typeof TIPOS_ASIENTO)[number]

export const asientos = pgTable('asientos', {
  id: id(),
  empresaId: empresaId(),
  ejercicio: integer('ejercicio').notNull(),
  numero: integer('numero').notNull(),
  fecha: date('fecha').notNull(),
  tipo: text('tipo', { enum: TIPOS_ASIENTO }).notNull(),
  concepto: text('concepto').notNull(),
  /** De qué nace: una venta, una compra, lo que se devuelve a una persona, un bien o un préstamo. Los escritos a mano y los saldos iniciales no nacen de nada. */
  documentoId: uuid('documento_id'),
  compraId: uuid('compra_id'),
  reembolsoId: uuid('reembolso_id'),
  activoId: uuid('activo_id'),
  prestamoId: uuid('prestamo_id'),
  /** El asiento que este deshace. */
  anulaId: uuid('anula_id'),
  /** Sus apuntes en una línea, solo en los escritos a mano: así el historial enseña qué había antes de un cambio. */
  detalle: text('detalle'),
  creadoEn: creadoEn(),
}, (t) => [
  unique('asientos_de_empresa').on(t.empresaId, t.id),
  unique('asientos_anula').on(t.anulaId),
  foreignKey({ name: 'asientos_anulado', columns: [t.empresaId, t.anulaId], foreignColumns: [t.empresaId, t.id] }),
  unique('asientos_numero').on(t.empresaId, t.ejercicio, t.numero),
  index('asientos_fecha').on(t.empresaId, t.fecha),
  foreignKey({ name: 'asientos_documento', columns: [t.empresaId, t.documentoId], foreignColumns: [documentosVenta.empresaId, documentosVenta.id] }),
  foreignKey({ name: 'asientos_compra', columns: [t.empresaId, t.compraId], foreignColumns: [documentosCompra.empresaId, documentosCompra.id] }),
  index('asientos_de_compra').on(t.compraId),
  foreignKey({ name: 'asientos_activo', columns: [t.empresaId, t.activoId], foreignColumns: [activos.empresaId, activos.id] }),
  foreignKey({ name: 'asientos_prestamo', columns: [t.empresaId, t.prestamoId], foreignColumns: [prestamos.empresaId, prestamos.id] }),
  index('asientos_de_activo').on(t.activoId),
  index('asientos_de_prestamo').on(t.prestamoId),
  check('asientos_origen', sql`num_nonnulls(${t.documentoId}, ${t.compraId}, ${t.reembolsoId}, ${t.activoId}, ${t.prestamoId}) = case when ${t.tipo} in ('manual', 'apertura', ${lista(ASIENTOS_CIERRE)}) then 0 else 1 end and (${t.tipo} in ('manual', 'apertura')) = (${t.detalle} is not null) and (${t.anulaId} is null or ${t.tipo} in ('manual', 'apertura', 'anulacion_activo', 'anulacion_prestamo', ${lista(ASIENTOS_CIERRE)}))`),
  check('asientos_tipo', sql`${t.tipo} in (${lista(TIPOS_ASIENTO)})`),
  check('asientos_ejercicio', sql`${t.ejercicio} = extract(year from ${t.fecha})`),
])

export const apuntes = pgTable('apuntes', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  empresaId: empresaId(),
  asientoId: uuid('asiento_id').notNull(),
  orden: integer('orden').notNull(),
  cuenta: text('cuenta').notNull(),
  debe: centimos('debe').notNull(),
  haber: centimos('haber').notNull(),
  reparto: reparto(),
}, (t) => [
  index('apuntes_cuenta').on(t.empresaId, t.cuenta),
  index('apuntes_asiento').on(t.asientoId),
  foreignKey({ name: 'apuntes_de_asiento', columns: [t.empresaId, t.asientoId], foreignColumns: [asientos.empresaId, asientos.id] }),
  foreignKey({ name: 'apuntes_de_cuenta', columns: [t.empresaId, t.cuenta], foreignColumns: [cuentas.empresaId, cuentas.codigo] }),
  check('apuntes_un_lado', sql`(${t.debe} > 0 and ${t.haber} = 0) or (${t.haber} > 0 and ${t.debe} = 0)`),
])

/** Asientos que se repiten, guardados para no volver a escribirlos. */
export const plantillasAsiento = pgTable('plantillas_asiento', {
  id: id(),
  empresaId: empresaId(),
  nombre: text('nombre').notNull(),
  concepto: text('concepto').notNull(),
  /** Importes en euros como texto. Pueden ir vacíos, para ponerlos cada vez. */
  apuntes: jsonb('apuntes').$type<ApuntePlantilla[]>().notNull(),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
}, (t) => [unique('plantillas_nombre').on(t.empresaId, t.nombre)])

/** Meses cerrados. Reabrir uno no borra su fila: queda quién, cuándo y por qué. */
export const bloqueos = pgTable('bloqueos', {
  id: id(),
  empresaId: empresaId(),
  /** Primer día del mes. */
  mes: date('mes').notNull(),
  cerradoPor: text('cerrado_por').notNull().references(() => usuarios.id),
  cerradoEn: momento('cerrado_en').notNull().defaultNow(),
  reabiertoPor: text('reabierto_por').references(() => usuarios.id),
  reabiertoEn: momento('reabierto_en'),
  motivo: text('motivo'),
}, (t) => [
  uniqueIndex('bloqueos_vigente').on(t.empresaId, t.mes).where(sql`${t.reabiertoEn} is null`),
  check('bloqueos_mes', sql`extract(day from ${t.mes}) = 1`),
  check('bloqueos_reabierto', sql`num_nulls(${t.reabiertoPor}, ${t.reabiertoEn}, ${t.motivo}) in (0, 3) and ${t.motivo} <> ''`),
])

/** Lo que la persona escribe de cada año: el cálculo del impuesto y los huecos de la memoria. */
export const ejercicios = pgTable('ejercicios', {
  id: id(),
  empresaId: empresaId(),
  anio: integer('anio').notNull(),
  impuesto: jsonb('impuesto').$type<ImpuestoGuardado>(),
  memoria: jsonb('memoria').$type<Record<string, string>>().notNull().default({}),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
}, (t) => [unique('ejercicios_anio').on(t.empresaId, t.anio), check('ejercicios_valido', sql`${t.anio} between 2000 and 2100`)])

/** Dinero que un cliente adelanta para pagar gastos a su nombre. Solo va a su libro: no es un ingreso. */
export const provisiones = pgTable('provisiones', {
  id: id(),
  empresaId: empresaId(),
  fecha: date('fecha').notNull(),
  contactoId: uuid('contacto_id').notNull(),
  importe: centimos('importe').notNull(),
  concepto: text('concepto').notNull(),
  /** Número de la factura en la que se refleja, si la hay. */
  factura: text('factura'),
  eliminadoEn: eliminadoEn(),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
}, (t) => [
  index('provisiones_fecha').on(t.empresaId, t.fecha),
  foreignKey({ name: 'provisiones_contacto', columns: [t.empresaId, t.contactoId], foreignColumns: [contactos.empresaId, contactos.id] }),
  check('provisiones_importe', sql`${t.importe} > 0`),
])

/** Tarjetas de crédito de la empresa. Cada una tiene su cuenta, con lo que se debe al banco hasta que la cobra. */
export const tarjetas = pgTable('tarjetas', {
  id: id(),
  empresaId: empresaId(),
  nombre: text('nombre').notNull(),
  cuenta: text('cuenta').notNull(),
  activa: boolean('activa').notNull().default(true),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
}, (t) => [
  unique('tarjetas_de_empresa').on(t.empresaId, t.id),
  unique('tarjetas_nombre').on(t.empresaId, t.nombre),
  unique('tarjetas_cuenta').on(t.empresaId, t.cuenta),
  foreignKey({ name: 'tarjetas_de_cuenta', columns: [t.empresaId, t.cuenta], foreignColumns: [cuentas.empresaId, cuentas.codigo] }),
])

// ─── Etiquetas ───

/** Tienda, departamento, proyecto... Lo que la persona quiera separar. */
export const gruposEtiquetas = pgTable('grupos_etiquetas', {
  id: id(),
  empresaId: empresaId(),
  nombre: text('nombre').notNull(),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
}, (t) => [unique('grupos_de_empresa').on(t.empresaId, t.id), unique('grupos_nombre').on(t.empresaId, t.nombre)])

export const etiquetas = pgTable('etiquetas', {
  id: id(),
  empresaId: empresaId(),
  grupoId: uuid('grupo_id').notNull(),
  nombre: text('nombre').notNull(),
  activa: boolean('activa').notNull().default(true),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
}, (t) => [
  unique('etiquetas_nombre').on(t.grupoId, t.nombre),
  foreignKey({ name: 'etiquetas_de_grupo', columns: [t.empresaId, t.grupoId], foreignColumns: [gruposEtiquetas.empresaId, gruposEtiquetas.id] }),
])

// ─── Bienes que duran años ───

export const activos = pgTable('activos', {
  id: id(),
  empresaId: empresaId(),
  nombre: text('nombre').notNull(),
  tipo: text('tipo', { enum: TIPOS_ACTIVO }).notNull(),
  cuenta: text('cuenta').notNull(),
  /** Vacías en un terreno, que no se amortiza. */
  cuentaAmortizacion: text('cuenta_amortizacion'),
  cuentaGasto: text('cuenta_gasto'),
  valor: centimos('valor').notNull(),
  residual: centimos('residual').notNull(),
  /** Tanto por ciento que se amortiza al año, con decimales para que 3 años sean 3 años. */
  porcentaje: numeric('porcentaje', { precision: 12, scale: 9 }).notNull(),
  fechaCompra: date('fecha_compra').notNull(),
  /** Puesta en marcha: desde aquí se cuentan los meses. */
  inicio: date('inicio').notNull(),
  /** Lo amortizado antes de usar el programa o antes del último cambio de porcentaje, y hasta qué día. */
  previo: centimos('previo').notNull(),
  previoHasta: date('previo_hasta'),
  compraId: uuid('compra_id'),
  notas: text('notas'),
  bajaFecha: date('baja_fecha'),
  bajaMotivo: text('baja_motivo', { enum: ['venta', 'baja'] }),
  /** Por cuánto se vendió, sin IVA. */
  bajaPrecio: centimos('baja_precio'),
  bajaFacturaId: uuid('baja_factura_id'),
  bajaAsientoId: uuid('baja_asiento_id'),
  eliminadoEn: eliminadoEn(),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
}, (t) => [
  unique('activos_de_empresa').on(t.empresaId, t.id),
  foreignKey({ name: 'activos_cuenta', columns: [t.empresaId, t.cuenta], foreignColumns: [cuentas.empresaId, cuentas.codigo] }),
  foreignKey({ name: 'activos_compra', columns: [t.empresaId, t.compraId], foreignColumns: [documentosCompra.empresaId, documentosCompra.id] }),
  foreignKey({ name: 'activos_factura', columns: [t.empresaId, t.bajaFacturaId], foreignColumns: [documentosVenta.empresaId, documentosVenta.id] }),
  check('activos_importes', sql`${t.valor} > 0 and ${t.residual} between 0 and ${t.valor} and ${t.previo} between 0 and ${t.valor} - ${t.residual} and ${t.porcentaje} between 0 and 100`),
  check('activos_amortiza', sql`(${t.porcentaje} = 0) = (${t.cuentaAmortizacion} is null) and (${t.cuentaAmortizacion} is null) = (${t.cuentaGasto} is null)`),
  check('activos_fechas', sql`${t.inicio} >= ${t.fechaCompra} and (${t.previo} = 0 or ${t.previoHasta} is not null)`),
  check('activos_baja', sql`num_nonnulls(${t.bajaFecha}, ${t.bajaMotivo}, ${t.bajaPrecio}, ${t.bajaAsientoId}) in (0, 4)`),
])

/** Lo amortizado de cada bien, con su asiento. */
export const amortizaciones = pgTable('amortizaciones', {
  id: id(),
  empresaId: empresaId(),
  activoId: uuid('activo_id').notNull(),
  /** Último día que cubre. */
  hasta: date('hasta').notNull(),
  importe: centimos('importe').notNull(),
  asientoId: uuid('asiento_id').notNull(),
  anuladaEn: momento('anulada_en'),
  creadoEn: creadoEn(),
}, (t) => [
  index('amortizaciones_activo').on(t.activoId),
  foreignKey({ name: 'amortizaciones_de_activo', columns: [t.empresaId, t.activoId], foreignColumns: [activos.empresaId, activos.id] }),
  foreignKey({ name: 'amortizaciones_asiento', columns: [t.empresaId, t.asientoId], foreignColumns: [asientos.empresaId, asientos.id] }),
  check('amortizaciones_importe', sql`${t.importe} > 0`),
])

// ─── Préstamos ───

export const prestamos = pgTable('prestamos', {
  id: id(),
  empresaId: empresaId(),
  /** Una póliza es un crédito del que se saca y se devuelve dinero cuando hace falta, hasta un límite. */
  clase: text('clase', { enum: CLASES_PRESTAMO }).notNull(),
  nombre: text('nombre').notNull(),
  /** Lo prestado, o lo que quedaba por devolver al empezar. En una póliza, su límite. */
  importe: centimos('importe').notNull(),
  fecha: date('fecha').notNull(),
  /** Interés anual vigente. */
  tipoInteres: porcentaje('tipo_interes').notNull(),
  /** Meses entre cuotas. Vacío en una póliza. */
  cada: integer('cada'),
  vence: date('vence').notNull(),
  cuentaCorto: text('cuenta_corto').notNull(),
  /** Una póliza solo tiene la de corto. */
  cuentaLargo: text('cuenta_largo'),
  /** Asiento con el que entró el dinero. Vacío si ya estaba en los saldos iniciales. */
  asientoId: uuid('asiento_id'),
  eliminadoEn: eliminadoEn(),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
}, (t) => [
  unique('prestamos_de_empresa').on(t.empresaId, t.id),
  unique('prestamos_corto').on(t.empresaId, t.cuentaCorto),
  unique('prestamos_largo').on(t.empresaId, t.cuentaLargo),
  foreignKey({ name: 'prestamos_cuenta_corto', columns: [t.empresaId, t.cuentaCorto], foreignColumns: [cuentas.empresaId, cuentas.codigo] }),
  foreignKey({ name: 'prestamos_cuenta_largo', columns: [t.empresaId, t.cuentaLargo], foreignColumns: [cuentas.empresaId, cuentas.codigo] }),
  check('prestamos_importe', sql`${t.importe} > 0 and ${t.tipoInteres} between 0 and 100`),
  check('prestamos_clase', sql`(${t.clase} = 'prestamo') = (${t.cada} is not null) and (${t.clase} = 'prestamo') = (${t.cuentaLargo} is not null)`),
])

export const cuotas = pgTable('cuotas', {
  id: id(),
  empresaId: empresaId(),
  prestamoId: uuid('prestamo_id').notNull(),
  numero: integer('numero').notNull(),
  fecha: date('fecha').notNull(),
  capital: centimos('capital').notNull(),
  interes: centimos('interes').notNull(),
  /** Interés anual con el que se ha calculado. */
  tipoInteres: porcentaje('tipo_interes').notNull(),
  /** Con su asiento, está pagada. */
  pagadaEn: date('pagada_en'),
  asientoId: uuid('asiento_id'),
}, (t) => [
  unique('cuotas_numero').on(t.prestamoId, t.numero),
  foreignKey({ name: 'cuotas_de_prestamo', columns: [t.empresaId, t.prestamoId], foreignColumns: [prestamos.empresaId, prestamos.id] }),
  foreignKey({ name: 'cuotas_asiento', columns: [t.empresaId, t.asientoId], foreignColumns: [asientos.empresaId, asientos.id] }),
  check('cuotas_importes', sql`${t.capital} >= 0 and ${t.interes} >= 0 and (${t.pagadaEn} is null) = (${t.asientoId} is null)`),
])

// ─── Ventas ───

export const series = pgTable('series', {
  id: id(),
  empresaId: empresaId(),
  nombre: text('nombre').notNull(),
  /** Rectificativas y simplificadas llevan series aparte (RD 1619/2012, artículos 6 y 7). */
  clase: text('clase', { enum: CLASES_SERIE }).notNull().default('factura'),
  /** Delante del año: con «F», las facturas de 2027 son F27-0001, F27-0002... */
  prefijo: text('prefijo').notNull(),
  predeterminada: boolean('predeterminada').notNull().default(false),
  activa: boolean('activa').notNull().default(true),
  ultimaFecha: date('ultima_fecha'),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
}, (t) => [
  unique('series_de_empresa').on(t.empresaId, t.id),
  unique('series_prefijo').on(t.empresaId, t.prefijo),
  check('series_clase', sql`${t.clase} in (${lista(CLASES_SERIE)})`),
  check('series_forma', sql`${t.prefijo} ~ '^[A-Z]{1,5}$'`),
])

export const documentosVenta = pgTable('documentos_venta', {
  id: id(),
  empresaId: empresaId(),
  clase: text('clase', { enum: CLASES_FACTURA }).notNull().default('factura'),
  estado: text('estado', { enum: ['borrador', 'emitida'] }).notNull().default('borrador'),
  /** Solo en rectificativas: qué factura corrige y por qué. */
  rectificaId: uuid('rectifica_id'),
  motivo: text('motivo', { enum: MOTIVOS }),
  /** F1, F2, R1... según la Orden HAC/1177/2024. Se fija al emitir. */
  tipoFactura: text('tipo_factura'),
  serieId: uuid('serie_id').notNull(),
  anio: integer('anio'),
  numero: integer('numero'),
  codigo: text('codigo'),
  fecha: date('fecha').notNull(),
  fechaOperacion: date('fecha_operacion'),
  contactoId: uuid('contacto_id'),
  descuento: porcentaje('descuento').notNull().default('0'),
  /** Vacío si no hay descuento, o en facturas anteriores a que se pudiera elegir. */
  tipoDescuento: text('tipo_descuento', { enum: TIPOS_DESCUENTO }),
  preciosConIva: boolean('precios_con_iva').notNull().default(false),
  retencion: text('retencion'),
  retencionPct: porcentaje('retencion_pct').notNull().default('0'),
  formaPago: text('forma_pago', { enum: FORMAS_PAGO }).notNull().default('transferencia'),
  /** Reparto del cobro: porcentaje y días desde la fecha de la factura. */
  plazos: jsonb('plazos').$type<{ dias: number; pct: string }[]>().notNull().default([{ dias: 0, pct: '100' }]),
  notas: text('notas'),
  base: centimos('base').notNull().default(sql`0`),
  cuotaIva: centimos('cuota_iva').notNull().default(sql`0`),
  cuotaRetencion: centimos('cuota_retencion').notNull().default(sql`0`),
  /** El cliente está en recargo de equivalencia. */
  conRecargo: boolean('con_recargo').notNull().default(false),
  cuotaRecargo: centimos('cuota_recargo').notNull().default(sql`0`),
  /** Pagado en nombre del cliente. Fuera de la base. */
  suplidos: centimos('suplidos').notNull().default(sql`0`),
  /** Lo que paga el cliente: base + IVA + recargo - retención + suplidos. */
  total: centimos('total').notNull().default(sql`0`),
  /** Contrato del que es una cuota. */
  contratoId: uuid('contrato_id'),
  /** Al emitir se guarda copia fija de todo lo que sale en la factura. */
  desglose: jsonb('desglose').$type<GrupoIva[]>(),
  emisor: jsonb('emisor').$type<Fiscal>(),
  cliente: jsonb('cliente').$type<Fiscal>(),
  emitidaEn: momento('emitida_en'),
  asientoId: uuid('asiento_id'),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
  eliminadoEn: eliminadoEn(),
}, (t) => [
  unique('documentos_de_empresa').on(t.empresaId, t.id),
  unique('documentos_numero').on(t.empresaId, t.serieId, t.anio, t.numero),
  unique('documentos_codigo').on(t.empresaId, t.codigo),
  index('documentos_fecha').on(t.empresaId, t.fecha),
  index('documentos_contacto').on(t.empresaId, t.contactoId),
  foreignKey({ name: 'documentos_serie', columns: [t.empresaId, t.serieId], foreignColumns: [series.empresaId, series.id] }),
  foreignKey({ name: 'documentos_contacto_fk', columns: [t.empresaId, t.contactoId], foreignColumns: [contactos.empresaId, contactos.id] }),
  check('documentos_estado', sql`${t.estado} in ('borrador', 'emitida')`),
  // Emitida: con todo. Borrador: sin número, porque el definitivo se asigna al emitir
  check('documentos_emitida', sql`case ${t.estado} when 'emitida'
    then num_nulls(${t.anio}, ${t.numero}, ${t.codigo}, ${t.desglose}, ${t.emisor}, ${t.emitidaEn}, ${t.asientoId}) = 0 and ${t.eliminadoEn} is null
      and (${t.clase} <> 'factura' or num_nulls(${t.contactoId}, ${t.cliente}) = 0) and (${t.total} > 0 or (${t.clase} = 'rectificativa' and ${t.total} <> 0))
    else num_nonnulls(${t.numero}, ${t.codigo}, ${t.emitidaEn}, ${t.asientoId}) = 0 end`),
  check('documentos_total', sql`${t.total} = ${t.base} + ${t.cuotaIva} + ${t.cuotaRecargo} - ${t.cuotaRetencion} + ${t.suplidos}`),
  check('documentos_clase', sql`${t.clase} in (${lista(CLASES_FACTURA)})`),
  check('documentos_rectifica', sql`(${t.clase} = 'rectificativa') = (${t.rectificaId} is not null) and (${t.clase} = 'rectificativa') = (${t.motivo} is not null)`),
  foreignKey({ name: 'documentos_rectifica_fk', columns: [t.empresaId, t.rectificaId], foreignColumns: [t.empresaId, t.id] }),
  index('documentos_rectifica_id').on(t.rectificaId),
  index('documentos_contrato').on(t.contratoId),
  foreignKey({ name: 'documentos_contrato_fk', columns: [t.empresaId, t.contratoId], foreignColumns: [documentosPrevios.empresaId, documentosPrevios.id] }),
])

export const lineasVenta = pgTable('lineas_venta', {
  id: id(),
  empresaId: empresaId(),
  documentoId: uuid('documento_id').notNull(),
  orden: integer('orden').notNull(),
  productoId: uuid('producto_id'),
  tipo: text('tipo', { enum: TIPOS_LINEA }).notNull().default('servicio'),
  concepto: text('concepto').notNull(),
  cantidad: decimal('cantidad').notNull(),
  precio: decimal('precio').notNull(),
  descuento: porcentaje('descuento').notNull().default('0'),
  /** Vacío si no hay descuento, o en facturas anteriores a que se pudiera elegir. */
  tipoDescuento: text('tipo_descuento', { enum: TIPOS_DESCUENTO }),
  iva: text('iva').notNull(),
  ivaPct: porcentaje('iva_pct').notNull(),
  importe: centimos('importe').notNull(),
  /** Línea del presupuesto, pedido o albarán de la que sale. */
  origenId: uuid('origen_id'),
  reparto: reparto(),
}, (t) => [
  index('lineas_documento').on(t.documentoId),
  foreignKey({ name: 'lineas_de_documento', columns: [t.empresaId, t.documentoId], foreignColumns: [documentosVenta.empresaId, documentosVenta.id] }),
  index('lineas_origen').on(t.origenId),
  foreignKey({ name: 'lineas_de_origen', columns: [t.empresaId, t.origenId], foreignColumns: [lineasPrevias.empresaId, lineasPrevias.id] }),
  foreignKey({ name: 'lineas_producto', columns: [t.empresaId, t.productoId], foreignColumns: [productos.empresaId, productos.id] }),
])

// ─── Presupuestos, proformas, pedidos y albaranes ───

const avance = (n: string) => text(n, { enum: AVANCES }).notNull().default('nada')

/** Ninguno es una factura: no llevan asiento ni registro, y se pueden volver a abrir mientras nada salga de ellos. */
export const documentosPrevios = pgTable('documentos_previos', {
  id: id(),
  empresaId: empresaId(),
  clase: text('clase', { enum: CLASES_PREVIO }).notNull(),
  estado: text('estado', { enum: ESTADOS_PREVIO }).notNull().default('borrador'),
  serieId: uuid('serie_id').notNull(),
  /** Se asigna al terminar el borrador, y se conserva aunque se vuelva a abrir. */
  codigo: text('codigo'),
  fecha: date('fecha').notNull(),
  /** Presupuesto y proforma: hasta cuándo valen. Pedido: entrega prevista. Contrato: final. */
  fechaLimite: date('fecha_limite'),
  contactoId: uuid('contacto_id'),
  descuento: porcentaje('descuento').notNull().default('0'),
  tipoDescuento: text('tipo_descuento', { enum: TIPOS_DESCUENTO }),
  preciosConIva: boolean('precios_con_iva').notNull().default(false),
  retencion: text('retencion'),
  retencionPct: porcentaje('retencion_pct').notNull().default('0'),
  formaPago: text('forma_pago', { enum: FORMAS_PAGO }).notNull().default('transferencia'),
  plazos: jsonb('plazos').$type<{ dias: number; pct: string }[]>().notNull().default([{ dias: 0, pct: '100' }]),
  notas: text('notas'),
  base: centimos('base').notNull().default(sql`0`),
  cuotaIva: centimos('cuota_iva').notNull().default(sql`0`),
  cuotaRetencion: centimos('cuota_retencion').notNull().default(sql`0`),
  conRecargo: boolean('con_recargo').notNull().default(false),
  cuotaRecargo: centimos('cuota_recargo').notNull().default(sql`0`),
  suplidos: centimos('suplidos').notNull().default(sql`0`),
  total: centimos('total').notNull().default(sql`0`),
  /** Copia de lo que se le dio al cliente. Vacía en borrador. */
  desglose: jsonb('desglose').$type<GrupoIva[]>(),
  emisor: jsonb('emisor').$type<Fiscal>(),
  cliente: jsonb('cliente').$type<Fiscal>(),
  /** Resumen de sus líneas: pasado a otro documento, entregado y facturado. */
  tomado: avance('tomado'),
  servido: avance('servido'),
  facturado: avance('facturado'),
  /** Solo en contratos: `fecha` es la de la primera factura y `fechaLimite`, la del final. */
  cadaMeses: integer('cada_meses'),
  avisoDias: integer('aviso_dias').notNull().default(30),
  /** Fecha de la próxima factura. Vacía si no quedan más. */
  proxima: date('proxima'),
  ultimaCuota: date('ultima_cuota'),
  /** Pedidos y albaranes: a qué dirección del cliente se lleva, y su copia al terminarlo. */
  direccionId: uuid('direccion_id'),
  entrega: jsonb('entrega').$type<Entrega>(),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
  eliminadoEn: eliminadoEn(),
}, (t) => [
  unique('previos_de_empresa').on(t.empresaId, t.id),
  unique('previos_codigo').on(t.empresaId, t.codigo),
  index('previos_fecha').on(t.empresaId, t.clase, t.fecha),
  index('previos_proxima').on(t.empresaId, t.proxima),
  index('previos_contacto').on(t.empresaId, t.contactoId),
  foreignKey({ name: 'previos_serie', columns: [t.empresaId, t.serieId], foreignColumns: [series.empresaId, series.id] }),
  foreignKey({ name: 'previos_contacto_fk', columns: [t.empresaId, t.contactoId], foreignColumns: [contactos.empresaId, contactos.id] }),
  check('previos_clase', sql`${t.clase} in (${lista(CLASES_PREVIO)})`),
  check('previos_estado', sql`${t.estado} = 'borrador' or (num_nulls(${t.codigo}, ${t.contactoId}, ${t.cliente}, ${t.emisor}, ${t.desglose}) = 0 and ${t.eliminadoEn} is null and case ${t.clase}
    when 'presupuesto' then ${t.estado} in ('enviado', 'aceptado', 'rechazado') when 'proforma' then ${t.estado} = 'enviado' when 'pedido' then ${t.estado} in ('confirmado', 'cancelado') when 'contrato' then ${t.estado} in ('activo', 'pausado') and ${t.cadaMeses} is not null else ${t.estado} = 'entregado' end)`),
  check('previos_total', sql`${t.total} = ${t.base} + ${t.cuotaIva} + ${t.cuotaRecargo} - ${t.cuotaRetencion} + ${t.suplidos}`),
  check('previos_avance', sql`${t.tomado} in (${lista(AVANCES)}) and ${t.servido} in (${lista(AVANCES)}) and ${t.facturado} in (${lista(AVANCES)})`),
])

export const lineasPrevias = pgTable('lineas_previas', {
  id: id(),
  empresaId: empresaId(),
  documentoId: uuid('documento_id').notNull(),
  orden: integer('orden').notNull(),
  productoId: uuid('producto_id'),
  tipo: text('tipo', { enum: TIPOS_LINEA }).notNull().default('servicio'),
  concepto: text('concepto').notNull(),
  cantidad: decimal('cantidad').notNull(),
  precio: decimal('precio').notNull(),
  descuento: porcentaje('descuento').notNull().default('0'),
  tipoDescuento: text('tipo_descuento', { enum: TIPOS_DESCUENTO }),
  iva: text('iva').notNull(),
  ivaPct: porcentaje('iva_pct').notNull(),
  importe: centimos('importe').notNull(),
  origenId: uuid('origen_id'),
  /** Cantidades que ya han pasado a otro documento (aunque esté en borrador), que se han entregado y que se han facturado. */
  tomado: decimal('tomado').notNull().default('0'),
  servido: decimal('servido').notNull().default('0'),
  facturado: decimal('facturado').notNull().default('0'),
}, (t) => [
  unique('previas_de_empresa').on(t.empresaId, t.id),
  index('previas_documento').on(t.documentoId),
  index('previas_origen').on(t.origenId),
  foreignKey({ name: 'previas_de_documento', columns: [t.empresaId, t.documentoId], foreignColumns: [documentosPrevios.empresaId, documentosPrevios.id] }),
  foreignKey({ name: 'previas_producto', columns: [t.empresaId, t.productoId], foreignColumns: [productos.empresaId, productos.id] }),
  foreignKey({ name: 'previas_de_origen', columns: [t.empresaId, t.origenId], foreignColumns: [t.empresaId, t.id] }),
])

export const vencimientos = pgTable('vencimientos', {
  id: id(),
  empresaId: empresaId(),
  documentoId: uuid('documento_id').notNull(),
  orden: integer('orden').notNull(),
  fecha: date('fecha').notNull(),
  importe: centimos('importe').notNull(),
}, (t) => [
  index('vencimientos_documento').on(t.documentoId),
  index('vencimientos_fecha').on(t.empresaId, t.fecha),
  foreignKey({ name: 'vencimientos_de_documento', columns: [t.empresaId, t.documentoId], foreignColumns: [documentosVenta.empresaId, documentosVenta.id] }),
])

export const cobros = pgTable('cobros', {
  id: id(),
  empresaId: empresaId(),
  documentoId: uuid('documento_id').notNull(),
  fecha: date('fecha').notNull(),
  importe: centimos('importe').notNull(),
  medio: text('medio', { enum: MEDIOS_COBRO }).notNull(),
  asientoId: uuid('asiento_id').notNull(),
  anuladoEn: momento('anulado_en'),
  asientoAnulacionId: uuid('asiento_anulacion_id'),
  creadoEn: creadoEn(),
}, (t) => [
  index('cobros_documento').on(t.documentoId),
  index('cobros_fecha').on(t.empresaId, t.fecha),
  foreignKey({ name: 'cobros_de_documento', columns: [t.empresaId, t.documentoId], foreignColumns: [documentosVenta.empresaId, documentosVenta.id] }),
  foreignKey({ name: 'cobros_asiento', columns: [t.empresaId, t.asientoId], foreignColumns: [asientos.empresaId, asientos.id] }),
  foreignKey({ name: 'cobros_asiento_anulacion', columns: [t.empresaId, t.asientoAnulacionId], foreignColumns: [asientos.empresaId, asientos.id] }),
  // Negativo: dinero que se devuelve al cliente
  check('cobros_importe', sql`${t.importe} <> 0`),
  check('cobros_medio', sql`${t.medio} in (${lista(MEDIOS_COBRO)})`),
  check('cobros_anulado', sql`(${t.anuladoEn} is null) = (${t.asientoAnulacionId} is null)`),
])

// ─── Compras ───

/** Personas de la empresa que adelantan dinero o viajan. La fase 8 añade aquí sus contratos. */
export const empleados = pgTable('empleados', {
  id: id(),
  empresaId: empresaId(),
  nombre: text('nombre').notNull(),
  tipo: text('tipo', { enum: TIPOS_EMPLEADO }).notNull().default('empleado'),
  /** Si también entra en el programa. Así apunta sus propios gastos. */
  usuarioId: text('usuario_id').references(() => usuarios.id),
  /** La subcuenta donde queda lo que se le debe. Se crea la primera vez y ya no cambia. */
  cuenta: text('cuenta'),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
  eliminadoEn: eliminadoEn(),
}, (t) => [
  unique('empleados_de_empresa').on(t.empresaId, t.id),
  unique('empleados_usuario').on(t.empresaId, t.usuarioId),
  unique('empleados_cuenta').on(t.empresaId, t.cuenta),
  foreignKey({ name: 'empleados_cuenta_fk', columns: [t.empresaId, t.cuenta], foreignColumns: [cuentas.empresaId, cuentas.codigo] }),
  check('empleados_tipo', sql`${t.tipo} in (${lista(TIPOS_EMPLEADO)})`),
])

/** Un gasto que se repite. Cada vez se copia el último confirmado, así que corregir uno corrige los siguientes. */
export const gastosRecurrentes = pgTable('gastos_recurrentes', {
  id: id(),
  empresaId: empresaId(),
  /** El gasto del que nace. */
  modeloId: uuid('modelo_id').notNull(),
  cadaMeses: integer('cada_meses').notNull(),
  inicio: date('inicio').notNull(),
  /** Fecha del siguiente. Vacía si no quedan más. */
  proxima: date('proxima'),
  hasta: date('hasta'),
  pausado: boolean('pausado').notNull().default(false),
  creadoPor: text('creado_por').notNull().references(() => usuarios.id),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
  eliminadoEn: eliminadoEn(),
}, (t) => [
  unique('recurrentes_de_empresa').on(t.empresaId, t.id),
  index('recurrentes_proxima').on(t.empresaId, t.proxima),
  check('recurrentes_cadencia', sql`${t.cadaMeses} in (${sql.raw(CADENCIAS.join(', '))})`),
])

/** Gastos: facturas de proveedores, tiques y desplazamientos. En borrador hasta que la persona los confirma. */
export const documentosCompra = pgTable('documentos_compra', {
  id: id(),
  empresaId: empresaId(),
  clase: text('clase', { enum: CLASES_COMPRA }).notNull().default('factura'),
  estado: text('estado', { enum: ['borrador', 'confirmado'] }).notNull().default('borrador'),
  /** Número propio, correlativo por años (G27-0001). Se asigna al confirmar y se conserva aunque se vuelva a abrir. */
  codigo: text('codigo'),
  contactoId: uuid('contacto_id'),
  /** El que ha puesto el proveedor en su factura. */
  numero: text('numero'),
  fecha: date('fecha').notNull(),
  vence: date('vence'),
  regimen: text('regimen', { enum: REGIMENES }).notNull().default('nacional'),
  /** Un tique solo permite deducir el IVA si lleva el NIF y el domicilio de la empresa (artículo 7.2 del RD 1619/2012). */
  conDatos: boolean('con_datos').notNull().default(true),
  retencion: text('retencion'),
  retencionPct: porcentaje('retencion_pct').notNull().default('0'),
  base: centimos('base').notNull().default(sql`0`),
  cuotaIva: centimos('cuota_iva').notNull().default(sql`0`),
  /** Parte del IVA que no se recupera: es más gasto. */
  noDeducible: centimos('no_deducible').notNull().default(sql`0`),
  cuotaRetencion: centimos('cuota_retencion').notNull().default(sql`0`),
  /** El que pone el documento. Para confirmar tiene que coincidir con la suma. */
  total: centimos('total').notNull().default(sql`0`),
  /** Si ya estaba pagado al apuntarlo: el pago se registra al confirmar. */
  pagadoMedio: text('pagado_medio', { enum: MEDIOS_PAGO }),
  pagadoFecha: date('pagado_fecha'),
  tarjetaId: uuid('tarjeta_id'),
  /** Quien lo ha pagado de su bolsillo o a quien se le deben los kilómetros y las dietas. */
  empleadoId: uuid('empleado_id'),
  /** Lo ha preparado el programa porque se repite. */
  recurrenteId: uuid('recurrente_id'),
  /** La persona ha visto el aviso de posible duplicado y ha dicho que no lo es. */
  noDuplicado: boolean('no_duplicado').notNull().default(false),
  notas: text('notas'),
  /** Copia de los datos del proveedor al confirmar, y cuenta en la que queda lo que se le debe. */
  proveedor: jsonb('proveedor').$type<Fiscal>(),
  cuentaProveedor: text('cuenta_proveedor'),
  asientoId: uuid('asiento_id'),
  confirmadoEn: momento('confirmado_en'),
  creadoPor: text('creado_por').notNull().references(() => usuarios.id),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
  eliminadoEn: eliminadoEn(),
}, (t) => [
  unique('compras_de_empresa').on(t.empresaId, t.id),
  unique('compras_codigo').on(t.empresaId, t.codigo),
  index('compras_fecha').on(t.empresaId, t.fecha),
  index('compras_contacto').on(t.empresaId, t.contactoId),
  foreignKey({ name: 'compras_contacto_fk', columns: [t.empresaId, t.contactoId], foreignColumns: [contactos.empresaId, contactos.id] }),
  foreignKey({ name: 'compras_cuenta_fk', columns: [t.empresaId, t.cuentaProveedor], foreignColumns: [cuentas.empresaId, cuentas.codigo] }),
  check('compras_clase', sql`${t.clase} in (${lista(CLASES_COMPRA)}) and ${t.regimen} in (${lista(REGIMENES)})`),
  check('compras_medio', sql`${t.pagadoMedio} in (${lista(MEDIOS_PAGO)}) and (${t.pagadoMedio} is null) = (${t.pagadoFecha} is null)`),
  index('compras_empleado').on(t.empresaId, t.empleadoId),
  index('compras_recurrente').on(t.recurrenteId),
  foreignKey({ name: 'compras_tarjeta_fk', columns: [t.empresaId, t.tarjetaId], foreignColumns: [tarjetas.empresaId, tarjetas.id] }),
  check('compras_de_tarjeta', sql`(${t.tarjetaId} is null or ${t.pagadoMedio} = 'tarjeta') and (${t.estado} = 'borrador' or ${t.pagadoMedio} is distinct from 'tarjeta' or ${t.tarjetaId} is not null)`),
  foreignKey({ name: 'compras_empleado_fk', columns: [t.empresaId, t.empleadoId], foreignColumns: [empleados.empresaId, empleados.id] }),
  foreignKey({ name: 'compras_recurrente_fk', columns: [t.empresaId, t.recurrenteId], foreignColumns: [gastosRecurrentes.empresaId, gastosRecurrentes.id] }),
  // Se debe a una persona si lo ha adelantado ella o si es su desplazamiento
  check('compras_de_empleado', sql`case when ${t.clase} = 'desplazamiento' then ${t.pagadoMedio} is null and ${t.contactoId} is null and (${t.estado} = 'borrador' or ${t.empleadoId} is not null)
    else ${t.empleadoId} is null or ${t.pagadoMedio} = 'empleado' end and (${t.estado} = 'borrador' or ${t.pagadoMedio} is distinct from 'empleado' or ${t.empleadoId} is not null)`),
  check('compras_estado', sql`case ${t.estado} when 'confirmado'
    then num_nulls(${t.codigo}, ${t.cuentaProveedor}, ${t.asientoId}, ${t.confirmadoEn}) = 0 and ${t.eliminadoEn} is null and ${t.total} <> 0
      and ${t.total} = ${t.base} + case when ${t.regimen} = 'nacional' then ${t.cuotaIva} else 0 end - ${t.cuotaRetencion}
    when 'borrador' then num_nonnulls(${t.cuentaProveedor}, ${t.asientoId}, ${t.confirmadoEn}) = 0 else false end`),
])

/** El archivo del que sale un gasto y lo que se ha leído en él. El contenido está en la carpeta de archivos. */
export const lecturasOcr = pgTable('lecturas_ocr', {
  id: id(),
  empresaId: empresaId(),
  documentoId: uuid('documento_id').notNull(),
  nombre: text('nombre').notNull(),
  tipo: text('tipo', { enum: TIPOS_ARCHIVO }).notNull(),
  bytes: integer('bytes').notNull(),
  /** SHA-256 del contenido: sirve para reconocer el mismo archivo si se vuelve a subir. */
  huella: text('huella').notNull(),
  estado: text('estado', { enum: ['pendiente', 'leida', 'fallida'] }).notNull().default('pendiente'),
  modo: text('modo', { enum: MODOS_LECTURA }),
  /** Quien firma la factura, si no estaba en los contactos. */
  proveedor: jsonb('proveedor').$type<ProveedorLeido>(),
  /** Lo que conviene que mire la persona. */
  dudas: text('dudas').array().notNull().default(sql`'{}'`).$type<Duda[]>(),
  creadoEn: creadoEn(),
  leidoEn: momento('leido_en'),
}, (t) => [
  unique('lecturas_documento').on(t.documentoId),
  index('lecturas_huella').on(t.empresaId, t.huella),
  foreignKey({ name: 'lecturas_documento_fk', columns: [t.empresaId, t.documentoId], foreignColumns: [documentosCompra.empresaId, documentosCompra.id] }),
  check('lecturas_tipo', sql`${t.tipo} in (${lista(TIPOS_ARCHIVO)}) and ${t.estado} in ('pendiente', 'leida', 'fallida') and ${t.modo} in (${lista(MODOS_LECTURA)})`),
])

export const lineasCompra = pgTable('lineas_compra', {
  id: id(),
  empresaId: empresaId(),
  documentoId: uuid('documento_id').notNull(),
  orden: integer('orden').notNull(),
  concepto: text('concepto').notNull(),
  /** Subcuenta de gasto o de activo. Vacía mientras no se elige. */
  cuenta: text('cuenta').notNull(),
  base: centimos('base').notNull(),
  iva: text('iva').notNull(),
  ivaPct: porcentaje('iva_pct').notNull(),
  cuota: centimos('cuota').notNull(),
  deduciblePct: porcentaje('deducible_pct').notNull().default('100'),
  reparto: reparto(),
}, (t) => [
  index('lineas_compra_documento').on(t.documentoId),
  foreignKey({ name: 'lineas_de_compra', columns: [t.empresaId, t.documentoId], foreignColumns: [documentosCompra.empresaId, documentosCompra.id] }),
  check('lineas_compra_deducible', sql`${t.deduciblePct} between 0 and 100`),
])

export const pagos = pgTable('pagos', {
  id: id(),
  empresaId: empresaId(),
  documentoId: uuid('documento_id').notNull(),
  fecha: date('fecha').notNull(),
  importe: centimos('importe').notNull(),
  medio: text('medio', { enum: MEDIOS_PAGO }).notNull(),
  tarjetaId: uuid('tarjeta_id'),
  asientoId: uuid('asiento_id').notNull(),
  anuladoEn: momento('anulado_en'),
  asientoAnulacionId: uuid('asiento_anulacion_id'),
  creadoEn: creadoEn(),
}, (t) => [
  index('pagos_documento').on(t.documentoId),
  index('pagos_fecha').on(t.empresaId, t.fecha),
  foreignKey({ name: 'pagos_de_documento', columns: [t.empresaId, t.documentoId], foreignColumns: [documentosCompra.empresaId, documentosCompra.id] }),
  foreignKey({ name: 'pagos_asiento', columns: [t.empresaId, t.asientoId], foreignColumns: [asientos.empresaId, asientos.id] }),
  foreignKey({ name: 'pagos_asiento_anulacion', columns: [t.empresaId, t.asientoAnulacionId], foreignColumns: [asientos.empresaId, asientos.id] }),
  foreignKey({ name: 'pagos_de_tarjeta', columns: [t.empresaId, t.tarjetaId], foreignColumns: [tarjetas.empresaId, tarjetas.id] }),
  // Negativo: dinero que devuelve el proveedor
  check('pagos_importe', sql`${t.importe} <> 0`),
  check('pagos_medio', sql`${t.medio} in (${lista(MEDIOS_PAGO)}) and (${t.medio} = 'tarjeta') = (${t.tarjetaId} is not null)`),
  check('pagos_anulado', sql`(${t.anuladoEn} is null) = (${t.asientoAnulacionId} is null)`),
])

/** Kilómetros y dietas de un desplazamiento, con lo que pide el artículo 9 del Reglamento del IRPF: día, lugar y motivo. */
export const tramos = pgTable('tramos', {
  id: id(),
  empresaId: empresaId(),
  documentoId: uuid('documento_id').notNull(),
  orden: integer('orden').notNull(),
  tipo: text('tipo', { enum: TIPOS_TRAMO }).notNull(),
  fecha: date('fecha').notNull(),
  lugar: text('lugar').notNull(),
  motivo: text('motivo').notNull(),
  /** Kilómetros o días. */
  cantidad: decimal('cantidad').notNull(),
  /** Euros por kilómetro o por día. */
  precio: decimal('precio').notNull(),
  noche: boolean('noche').notNull().default(false),
  extranjero: boolean('extranjero').notNull().default(false),
  importe: centimos('importe').notNull(),
  /** Parte que pasa del límite exento y tributa en la nómina de la persona. */
  exceso: centimos('exceso').notNull().default(sql`0`),
}, (t) => [
  index('tramos_documento').on(t.documentoId),
  foreignKey({ name: 'tramos_de_compra', columns: [t.empresaId, t.documentoId], foreignColumns: [documentosCompra.empresaId, documentosCompra.id] }),
  check('tramos_tipo', sql`${t.tipo} in (${lista(TIPOS_TRAMO)}) and ${t.exceso} between 0 and ${t.importe}`),
])

/** Dinero que la empresa devuelve a una persona por lo que ha adelantado. */
export const reembolsos = pgTable('reembolsos', {
  id: id(),
  empresaId: empresaId(),
  empleadoId: uuid('empleado_id').notNull(),
  fecha: date('fecha').notNull(),
  importe: centimos('importe').notNull(),
  medio: text('medio', { enum: MEDIOS_COBRO }).notNull(),
  asientoId: uuid('asiento_id').notNull(),
  anuladoEn: momento('anulado_en'),
  asientoAnulacionId: uuid('asiento_anulacion_id'),
  creadoEn: creadoEn(),
}, (t) => [
  unique('reembolsos_de_empresa').on(t.empresaId, t.id),
  index('reembolsos_empleado').on(t.empresaId, t.empleadoId),
  foreignKey({ name: 'reembolsos_de_empleado', columns: [t.empresaId, t.empleadoId], foreignColumns: [empleados.empresaId, empleados.id] }),
  foreignKey({ name: 'reembolsos_asiento', columns: [t.empresaId, t.asientoId], foreignColumns: [asientos.empresaId, asientos.id] }),
  foreignKey({ name: 'reembolsos_asiento_anulacion', columns: [t.empresaId, t.asientoAnulacionId], foreignColumns: [asientos.empresaId, asientos.id] }),
  check('reembolsos_importe', sql`${t.importe} > 0`),
  check('reembolsos_medio', sql`${t.medio} in (${lista(MEDIOS_COBRO)})`),
  check('reembolsos_anulado', sql`(${t.anuladoEn} is null) = (${t.asientoAnulacionId} is null)`),
])

// ─── Registros de facturación (Orden HAC/1177/2024). Preparado, sin enviar nada ───

export const registrosFacturacion = pgTable('registros_facturacion', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  empresaId: empresaId(),
  secuencia: integer('secuencia').notNull(),
  tipo: text('tipo', { enum: ['alta', 'anulacion'] }).notNull(),
  documentoId: uuid('documento_id').notNull(),
  datos: jsonb('datos').$type<Record<string, unknown>>().notNull(),
  huella: text('huella').notNull(),
  huellaAnterior: text('huella_anterior').notNull(),
}, (t) => [
  unique('registros_secuencia').on(t.empresaId, t.secuencia),
  foreignKey({ name: 'registros_de_documento', columns: [t.empresaId, t.documentoId], foreignColumns: [documentosVenta.empresaId, documentosVenta.id] }),
])

export const eventosFacturacion = pgTable('eventos_facturacion', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  empresaId: empresaId(),
  secuencia: integer('secuencia').notNull(),
  tipo: text('tipo', { enum: ['inicio', 'cadena_correcta', 'cadena_rota'] }).notNull(),
  detalle: text('detalle'),
  generadoEn: text('generado_en').notNull(),
  huella: text('huella').notNull(),
  huellaAnterior: text('huella_anterior').notNull(),
}, (t) => [unique('eventos_secuencia').on(t.empresaId, t.secuencia)])

// ─── Envíos ───

/** Cuenta de correo desde la que envía la empresa. La contraseña se guarda cifrada. */
export const correoEmpresa = pgTable('correo_empresa', {
  empresaId: uuid('empresa_id').primaryKey().references(() => empresas.id),
  direccion: text('direccion').notNull(),
  nombre: text('nombre').notNull(),
  servidor: text('servidor').notNull(),
  puerto: integer('puerto').notNull(),
  usuario: text('usuario').notNull(),
  claveCifrada: text('clave_cifrada').notNull(),
  creadoEn: creadoEn(),
  actualizadoEn: actualizadoEn(),
}, (t) => [check('correo_puerto', sql`${t.puerto} between 1 and 65535`)])

/** Lo que se ha enviado a los clientes. Solo se añade. */
export const envios = pgTable('envios', {
  id: id(),
  empresaId: empresaId(),
  documentoId: uuid('documento_id'),
  previoId: uuid('previo_id'),
  clase: text('clase', { enum: CLASES_ENVIO }).notNull(),
  canal: text('canal', { enum: CANALES }).notNull(),
  para: text('para').notNull(),
  asunto: text('asunto'),
  texto: text('texto').notNull(),
  usuarioNombre: text('usuario_nombre'),
  creadoEn: creadoEn(),
}, (t) => [
  index('envios_documento').on(t.empresaId, t.documentoId),
  index('envios_previo').on(t.empresaId, t.previoId),
  foreignKey({ name: 'envios_de_documento', columns: [t.empresaId, t.documentoId], foreignColumns: [documentosVenta.empresaId, documentosVenta.id] }),
  foreignKey({ name: 'envios_de_previo', columns: [t.empresaId, t.previoId], foreignColumns: [documentosPrevios.empresaId, documentosPrevios.id] }),
  check('envios_uno', sql`(${t.documentoId} is null) <> (${t.previoId} is null)`),
  check('envios_clase', sql`${t.clase} in (${lista(CLASES_ENVIO)}) and ${t.canal} in (${lista(CANALES)})`),
])
