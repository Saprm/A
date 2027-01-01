// Aparte del esquema de la base de datos, para poder usarlos en el navegador
export const CLASES_COMPRA = ['factura', 'tique'] as const
export type ClaseCompra = (typeof CLASES_COMPRA)[number]
/** Quién declara el IVA: el proveedor, que lo cobra en su factura, o la propia empresa. */
export const REGIMENES = ['nacional', 'intracomunitaria', 'inversion'] as const
export type Regimen = (typeof REGIMENES)[number]
export const SITUACIONES_COMPRA = ['borrador', 'pendiente', 'parcial', 'vencida', 'pagada', 'a_favor'] as const
export type SituacionCompra = (typeof SITUACIONES_COMPRA)[number]
/** Tipos de IVA que se ofrecen al comprar. «exenta20» se enseña como «Sin IVA»: exento o no sujeto. */
export const IVAS_COMPRA = ['iva21', 'iva10', 'iva4', 'exenta20'] as const
/** Parte del IVA que se puede deducir. La mitad es lo que la ley presume en turismos (artículo 95.Tres.2.ª de la Ley 37/1992). */
export const DEDUCIBLES = ['100', '50', '0'] as const

export const MOTIVOS_DUPLICADO = ['archivo', 'numero', 'importe'] as const
export type MotivoDuplicado = (typeof MOTIVOS_DUPLICADO)[number]
