import type { CLASES_PAPEL, Regimen } from '@/modulos/compras/tipos'
import type { MedioCobro } from '@/modulos/ventas/tipos'

export const TIPOS_ARCHIVO = ['pdf', 'jpg', 'png', 'webp', 'xml'] as const
export type TipoArchivo = (typeof TIPOS_ARCHIVO)[number]
/** De dónde han salido los datos: del texto del PDF, de reconocer la imagen o de una factura electrónica. */
export const MODOS_LECTURA = ['texto', 'imagen', 'ubl', 'facturae'] as const
export type ModoLectura = (typeof MODOS_LECTURA)[number]

/** Lo que conviene mirar antes de confirmar. */
export const DUDAS = ['proveedor', 'numero', 'fecha', 'vence', 'total', 'lineas', 'cuenta', 'retencion', 'regimen', 'pagado', 'empresa'] as const
export type Duda = (typeof DUDAS)[number]

export type LineaTexto = { texto: string; /** De 0 a 100. El texto de un PDF siempre es 100. */ confianza: number }
/** Quien firma la factura, si todavía no está en los contactos. */
export type ProveedorLeido = { nombre: string; nif: string | null; pais: string; direccion?: string; codigoPostal?: string; municipio?: string; provincia?: string }
export type Leido = {
  clase: (typeof CLASES_PAPEL)[number]; regimen: Regimen; numero: string | null; fecha: string | null; vence: string | null; total: bigint
  lineas: { base: bigint; iva: string; cuota: bigint }[]; /** En porcentaje. */ retencionPct: string | null; cuotaRetencion: bigint
  /** Aparece el NIF de la empresa. */ conDatos: boolean; pagado: MedioCobro | null
  /** NIF de la factura que no son los de la empresa. El primero es el más probable. */ nifs: string[]; proveedor: ProveedorLeido | null
  dudas: Duda[]
}
