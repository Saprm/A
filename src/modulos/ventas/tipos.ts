// Aparte del esquema de la base de datos, para poder usarlos en el navegador
export const TIPOS_CONTACTO = ['empresa', 'autonomo', 'particular'] as const
export const TIPOS_PRODUCTO = ['producto', 'servicio'] as const
export const FORMAS_PAGO = ['transferencia', 'efectivo', 'tarjeta', 'domiciliacion'] as const
export const MEDIOS_COBRO = ['banco', 'caja'] as const
/** El primero es el que se propone. Dentro de la factura, todos se contabilizan igual: restan de la venta. */
export const TIPOS_DESCUENTO = ['comercial', 'pronto_pago', 'rappel', 'promocion', 'otro'] as const
export type TipoDescuento = (typeof TIPOS_DESCUENTO)[number]
export type TipoContacto = (typeof TIPOS_CONTACTO)[number]
export type TipoProducto = (typeof TIPOS_PRODUCTO)[number]
export type FormaPago = (typeof FORMAS_PAGO)[number]
export type MedioCobro = (typeof MEDIOS_COBRO)[number]

/** Datos que salen en la factura. Los importes viajan como texto, en céntimos. */
export type Fiscal = {
  razonSocial: string; nombreComercial: string | null; nif: string; direccion: string | null; codigoPostal: string | null
  municipio: string | null; provincia: string | null; email: string | null; telefono: string | null
  iban?: string | null; pie?: string | null; color?: string | null; logo?: string | null
}
export type GrupoIva = { iva: string; nombre: string; pct: string; base: string; cuota: string; mencion: string | null }

/** Lo que se ve de una factura emitida según sus cobros y vencimientos. */
export const SITUACIONES = ['borrador', 'pendiente', 'parcial', 'vencida', 'cobrada'] as const
export type Situacion = (typeof SITUACIONES)[number]
