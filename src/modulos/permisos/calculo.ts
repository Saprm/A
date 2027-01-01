import type { Rol } from '@/db/esquema'

export type Area = 'ventas' | 'gastos' | 'bancos' | 'contabilidad' | 'productos' | 'crm' | 'equipo' | 'ajustes'

/**
 * todo: ver y cambiar · ver: solo consultar · comentar: consultar y comentar · reservar: consultar y reservar
 * propio: solo lo suyo · importes: importes de nómina · resumen: resumen de nóminas · no: sin acceso
 */
export type Nivel = 'todo' | 'ver' | 'comentar' | 'reservar' | 'propio' | 'importes' | 'resumen' | 'no'

/** Tabla del apartado 10 de la especificación. */
export const PERMISOS: Record<Area, Record<Rol, Nivel>> = {
  ventas: { administrador: 'todo', contable: 'todo', comercial: 'todo', empleado: 'no', asesor: 'ver' },
  gastos: { administrador: 'todo', contable: 'todo', comercial: 'propio', empleado: 'propio', asesor: 'ver' },
  bancos: { administrador: 'todo', contable: 'todo', comercial: 'no', empleado: 'no', asesor: 'ver' },
  contabilidad: { administrador: 'todo', contable: 'todo', comercial: 'no', empleado: 'no', asesor: 'comentar' },
  productos: { administrador: 'todo', contable: 'ver', comercial: 'reservar', empleado: 'no', asesor: 'ver' },
  crm: { administrador: 'todo', contable: 'ver', comercial: 'todo', empleado: 'propio', asesor: 'no' },
  equipo: { administrador: 'todo', contable: 'importes', comercial: 'propio', empleado: 'propio', asesor: 'resumen' },
  ajustes: { administrador: 'todo', contable: 'no', comercial: 'no', empleado: 'no', asesor: 'no' },
}

export const nivel = (rol: Rol, area: Area): Nivel => PERMISOS[area][rol]
export const puedeTodo = (rol: Rol, area: Area) => nivel(rol, area) === 'todo'
/** Consultar el área entera. Quien solo accede a lo suyo o a un resumen no entra aquí. */
export const puedeVer = (rol: Rol, area: Area) => ['todo', 'ver', 'comentar', 'reservar'].includes(nivel(rol, area))
/** Crear y cambiar gastos. Con nivel «propio», solo los suyos. */
export const puedeGastos = (rol: Rol, para: 'ver' | 'cambiar') => puedeTodo(rol, 'gastos') || nivel(rol, 'gastos') === 'propio' || (para === 'ver' && puedeVer(rol, 'gastos'))

export class SinPermiso extends Error {
  constructor() { super('Tu rol en esta empresa no permite hacer esto.') }
}

/** Fallo esperado, con una explicación para la persona y, si se sabe, el campo que hay que revisar. */
export class NoSePuede extends Error {
  constructor(mensaje: string, readonly campo?: string) { super(mensaje) }
}
