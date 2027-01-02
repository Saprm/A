import { sql } from 'drizzle-orm'
import {
  bigint, bigserial, boolean, check, date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core'
import { ROLES, TIPOS_EMPRESA } from '../modulos/empresas/tipos'

export { ROLES, TIPOS_EMPRESA }
export type { Rol, TipoEmpresa } from '../modulos/empresas/tipos'

const fecha = (nombre: string) => timestamp(nombre, { withTimezone: true })
const creado = () => fecha('creado_en').notNull().defaultNow()
const actualizado = () => fecha('actualizado_en').notNull().defaultNow()

// ─── Acceso (Better Auth). Sus nombres de campo son fijos; las columnas, en español ───

export const usuarios = pgTable('usuarios', {
  id: text('id').primaryKey(),
  name: text('nombre').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verificado').notNull().default(false),
  image: text('imagen'),
  twoFactorEnabled: boolean('dos_pasos').default(false),
  esPropietario: boolean('es_propietario').notNull().default(false),
  debeCambiarClave: boolean('debe_cambiar_clave').notNull().default(false),
  createdAt: creado(),
  updatedAt: actualizado(),
}, (t) => [
  // Solo puede haber una persona propietaria del programa
  uniqueIndex('usuarios_un_propietario').on(t.esPropietario).where(sql`${t.esPropietario}`),
])

export const sesiones = pgTable('sesiones', {
  id: text('id').primaryKey(),
  expiresAt: fecha('caduca_en').notNull(),
  token: text('token').notNull().unique(),
  ipAddress: text('ip'),
  userAgent: text('navegador'),
  userId: text('usuario_id').notNull().references(() => usuarios.id, { onDelete: 'cascade' }),
  createdAt: creado(),
  updatedAt: actualizado(),
}, (t) => [index('sesiones_usuario').on(t.userId)])

export const cuentasAcceso = pgTable('cuentas_acceso', {
  id: text('id').primaryKey(),
  accountId: text('cuenta_id').notNull(),
  providerId: text('proveedor').notNull(),
  userId: text('usuario_id').notNull().references(() => usuarios.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: fecha('access_token_caduca_en'),
  refreshTokenExpiresAt: fecha('refresh_token_caduca_en'),
  scope: text('ambito'),
  password: text('clave'),
  createdAt: creado(),
  updatedAt: actualizado(),
}, (t) => [index('cuentas_acceso_usuario').on(t.userId)])

export const verificaciones = pgTable('verificaciones', {
  id: text('id').primaryKey(),
  identifier: text('identificador').notNull(),
  value: text('valor').notNull(),
  expiresAt: fecha('caduca_en').notNull(),
  createdAt: creado(),
  updatedAt: actualizado(),
}, (t) => [index('verificaciones_identificador').on(t.identifier)])

export const dosPasos = pgTable('dos_pasos', {
  id: text('id').primaryKey(),
  secret: text('secreto').notNull(),
  backupCodes: text('codigos_reserva').notNull(),
  userId: text('usuario_id').notNull().references(() => usuarios.id, { onDelete: 'cascade' }),
  verified: boolean('verificado').default(true),
  failedVerificationCount: integer('fallos').default(0),
  lockedUntil: fecha('bloqueado_hasta'),
}, (t) => [index('dos_pasos_usuario').on(t.userId)])

export const limitesIntentos = pgTable('limites_intentos', {
  id: text('id').primaryKey(),
  key: text('clave').notNull().unique(),
  count: integer('cuenta').notNull(),
  lastRequest: bigint('ultimo', { mode: 'number' }).notNull(),
})

// ─── Empresas ───

export const ORIGENES = ['web', 'movil', 'tarea', 'ia', 'mcp', 'sistema'] as const
export type Origen = (typeof ORIGENES)[number]

const lista = (valores: readonly string[]) => sql.raw(valores.map((v) => `'${v}'`).join(', '))

export const empresas = pgTable('empresas', {
  id: uuid('id').primaryKey().defaultRandom(),
  tipo: text('tipo', { enum: TIPOS_EMPRESA }).notNull(),
  razonSocial: text('razon_social').notNull(),
  nombreComercial: text('nombre_comercial'),
  nif: text('nif'),
  direccion: text('direccion'),
  codigoPostal: text('codigo_postal'),
  municipio: text('municipio'),
  provincia: text('provincia'),
  email: text('email'),
  telefono: text('telefono'),
  /** Cuadro de cuentas y longitud de las subcuentas. No cambian después del primer asiento. */
  plan: text('plan', { enum: ['pymes', 'normal'] }).notNull().default('pymes'),
  longitudCuenta: integer('longitud_cuenta').notNull().default(8),
  iban: text('iban'),
  /** Imagen incrustada (data:image/png;base64,...), para que viaje con la copia de seguridad. */
  logo: text('logo'),
  colorFactura: text('color_factura'),
  pieFactura: text('pie_factura'),
  /** Hasta 3.000 € en vez de 400 €: comercio minorista, hostelería y demás del artículo 4.2 del RD 1619/2012. */
  tiqueAmplio: boolean('tique_amplio').notNull().default(false),
  /** Completa: asientos, balances y cierre. Simplificada: solo los libros de un autónomo; los asientos se hacen igual, pero no se enseñan. */
  modo: text('modo', { enum: ['completa', 'simplificada'] }).notNull().default('completa'),
  /** Si antes llevaba la simplificada, el 1 de enero en que empezó la completa con sus saldos iniciales. */
  completaDesde: date('completa_desde'),
  /** Datos inventados: la única clase de empresa que se puede borrar de verdad. */
  esEjemplo: boolean('es_ejemplo').notNull().default(false),
  creadoEn: creado(),
  actualizadoEn: actualizado(),
  /** Con fecha, está en la papelera. */
  eliminadoEn: fecha('eliminado_en'),
}, (t) => [
  check('empresas_tipo', sql`${t.tipo} in (${lista(TIPOS_EMPRESA)})`),
  check('empresas_plan', sql`${t.plan} in ('pymes', 'normal') and ${t.longitudCuenta} between 6 and 12`),
  check('empresas_modo', sql`${t.modo} = 'completa' or (${t.modo} = 'simplificada' and ${t.tipo} = 'autonomo' and ${t.completaDesde} is null)`),
  check('empresas_razon_social', sql`length(trim(${t.razonSocial})) > 0`),
])

export const miembros = pgTable('miembros', {
  empresaId: uuid('empresa_id').notNull().references(() => empresas.id),
  usuarioId: text('usuario_id').notNull().references(() => usuarios.id),
  rol: text('rol', { enum: ROLES }).notNull(),
  creadoEn: creado(),
  actualizadoEn: actualizado(),
}, (t) => [
  primaryKey({ columns: [t.empresaId, t.usuarioId] }),
  index('miembros_usuario').on(t.usuarioId),
  check('miembros_rol', sql`${t.rol} in (${lista(ROLES)})`),
])

export type Cambios = Record<string, { antes: unknown; despues: unknown }>

/** Lo escribe solo un disparador de la base de datos (migración 0001). */
export const historial = pgTable('historial', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  empresaId: uuid('empresa_id').notNull().references(() => empresas.id),
  fecha: fecha('fecha').notNull().default(sql`clock_timestamp()`),
  usuarioId: text('usuario_id'),
  usuarioNombre: text('usuario_nombre'),
  origen: text('origen', { enum: ORIGENES }).notNull(),
  accion: text('accion', { enum: ['crear', 'cambiar', 'borrar'] }).notNull(),
  entidad: text('entidad').notNull(),
  entidadId: text('entidad_id').notNull(),
  descripcion: text('descripcion'),
  cambios: jsonb('cambios').$type<Cambios>().notNull(),
}, (t) => [
  index('historial_empresa_fecha').on(t.empresaId, t.id),
  check('historial_origen', sql`${t.origen} in (${lista(ORIGENES)})`),
])

// ─── Programa (comunes a todas las empresas; solo la persona propietaria) ───

export const ajustesPrograma = pgTable('ajustes_programa', {
  clave: text('clave').primaryKey(),
  valor: text('valor').notNull(),
  actualizadoEn: actualizado(),
})

export const TIPOS_COPIA = ['automatica', 'manual', 'antes_de_actualizar', 'antes_de_restaurar'] as const
export type TipoCopia = (typeof TIPOS_COPIA)[number]

export const copias = pgTable('copias', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  fecha: fecha('fecha').notNull().defaultNow(),
  tipo: text('tipo', { enum: TIPOS_COPIA }).notNull(),
  archivo: text('archivo'),
  bytes: bigint('bytes', { mode: 'number' }),
  correcta: boolean('correcta').notNull(),
  error: text('error'),
  segundaUbicacion: text('segunda_ubicacion', { enum: ['correcta', 'error', 'sin_configurar'] }).notNull(),
}, (t) => [check('copias_tipo', sql`${t.tipo} in (${lista(TIPOS_COPIA)})`)])

export * from './esquema-negocio'
