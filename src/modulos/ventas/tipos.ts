import { CLASES_PREVIO } from '../previos/tipos'

// Aparte del esquema de la base de datos, para poder usarlos en el navegador
export const TIPOS_CONTACTO = ['empresa', 'autonomo', 'particular'] as const
export const TIPOS_PRODUCTO = ['producto', 'servicio'] as const
export const FORMAS_PAGO = ['transferencia', 'efectivo', 'tarjeta', 'domiciliacion'] as const
export const MEDIOS_COBRO = ['banco', 'caja'] as const
/** El primero es el que se propone. Dentro de la factura, todos se contabilizan igual: restan de la venta. */
export const TIPOS_DESCUENTO = ['comercial', 'pronto_pago', 'rappel', 'promocion', 'otro'] as const
export type TipoDescuento = (typeof TIPOS_DESCUENTO)[number]
/** Un suplido es algo que se paga en nombre del cliente: suma al total, pero no es una venta ni lleva IVA. */
export const TIPOS_LINEA = [...TIPOS_PRODUCTO, 'suplido'] as const
export type TipoLinea = (typeof TIPOS_LINEA)[number]
/** Facturas de verdad: con número, asiento y registro. Una vez emitidas no se tocan. */
export const CLASES_FACTURA = ['factura', 'simplificada', 'rectificativa'] as const
export type ClaseFactura = (typeof CLASES_FACTURA)[number]
export const CLASES_SERIE = [...CLASES_FACTURA, ...CLASES_PREVIO] as const
export type ClaseSerie = (typeof CLASES_SERIE)[number]
/** Por qué se corrige una factura. Decide la cuenta del asiento y la clave del registro. */
export const MOTIVOS = ['devolucion', 'descuento', 'pronto_pago', 'rappel', 'error', 'impuesto', 'datos'] as const
export type Motivo = (typeof MOTIVOS)[number]
/** Se corrigen con un porcentaje sobre lo facturado. */
export const MOTIVOS_DESCUENTO: readonly Motivo[] = ['descuento', 'pronto_pago', 'rappel']
export type TipoContacto = (typeof TIPOS_CONTACTO)[number]
export type TipoProducto = (typeof TIPOS_PRODUCTO)[number]
export type FormaPago = (typeof FORMAS_PAGO)[number]
export type MedioCobro = (typeof MEDIOS_COBRO)[number]

/** Datos que salen en la factura. Los importes viajan como texto, en céntimos. */
export type Fiscal = {
  /** Dos letras. Sin él, España: así se guardaron las primeras facturas. */
  pais?: string
  razonSocial: string; nombreComercial: string | null; nif: string; direccion: string | null; codigoPostal: string | null
  municipio: string | null; provincia: string | null; email: string | null; telefono: string | null
  iban?: string | null; pie?: string | null; color?: string | null; logo?: string | null
}
export type GrupoIva = { iva: string; nombre: string; pct: string; base: string; cuota: string; mencion: string | null; /** Cómo lo llama la Agencia Tributaria: S1, S2, N2, E1... */ calificacion?: string; recargoPct?: string; recargo?: string }

/** Lo que se ve de una factura emitida según sus cobros y vencimientos. */
export const SITUACIONES = ['borrador', 'pendiente', 'parcial', 'vencida', 'cobrada', 'devolver', 'rectificada', 'corrige'] as const
export type Situacion = (typeof SITUACIONES)[number]
