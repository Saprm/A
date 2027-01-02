// Aparte del esquema de la base de datos, para poder usarlos en el navegador
export const CLASES_COMPRA = ['factura', 'tique', 'desplazamiento'] as const
/** Las que llegan en un papel de un proveedor. Un desplazamiento es kilometraje o dietas que se deben a una persona de la empresa. */
export const CLASES_PAPEL = ['factura', 'tique'] as const
export type ClaseCompra = (typeof CLASES_COMPRA)[number]
/** Quién declara el IVA: el proveedor, que lo cobra en su factura, o la propia empresa. */
export const REGIMENES = ['nacional', 'intracomunitaria', 'inversion'] as const
export type Regimen = (typeof REGIMENES)[number]
export const SITUACIONES_COMPRA = ['borrador', 'pendiente', 'parcial', 'vencida', 'pagada', 'a_favor', 'en_cuenta'] as const
export type SituacionCompra = (typeof SITUACIONES_COMPRA)[number]
/** Tipos de IVA que se ofrecen al comprar. «exenta20» se enseña como «Sin IVA»: exento o no sujeto. */
export const IVAS_COMPRA = ['iva21', 'iva10', 'iva4', 'exenta20'] as const
/** Parte del IVA que se puede deducir. La mitad es lo que la ley presume en turismos (artículo 95.Tres.2.ª de la Ley 37/1992). */
export const DEDUCIBLES = ['100', '50', '0'] as const

export const MOTIVOS_DUPLICADO = ['archivo', 'numero', 'importe', 'repetido'] as const
export type MotivoDuplicado = (typeof MOTIVOS_DUPLICADO)[number]

/** Cómo se paga un gasto: con dinero de la empresa, con una tarjeta de crédito que el banco cobra después o del bolsillo de una persona, a la que después se le devuelve. */
export const MEDIOS_PAGO = ['banco', 'caja', 'tarjeta', 'empleado'] as const
export type MedioPago = (typeof MEDIOS_PAGO)[number]
/** Quién adelanta el dinero. Decide la cuenta donde queda lo que se le debe. */
export const TIPOS_EMPLEADO = ['empleado', 'socio', 'titular'] as const
export type TipoEmpleado = (typeof TIPOS_EMPLEADO)[number]
export const TIPOS_TRAMO = ['km', 'dieta'] as const
export type TipoTramo = (typeof TIPOS_TRAMO)[number]
/** Cada cuántos meses se repite un gasto. */
export const CADENCIAS = [1, 2, 3, 6, 12] as const
