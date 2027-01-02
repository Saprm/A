import { sumar } from '@/modulos/dinero/calculo'

/**
 * Conceptos de los libros de ingresos y de gastos: los del último modelo del IRPF, como piden los artículos 2.1.d) y 3.1.d) de la Orden HAC/773/2019.
 * Son los del modelo 100 de 2025 (Orden HAC/277/2026), apartado D1.
 */
export const CONCEPTOS = [
  'explotacion', 'subvenciones', 'subvencionesCapital', 'masExistencias', 'otrosIngresos', 'noIngreso',
  'existencias', 'menosExistencias', 'otrosConsumos', 'sueldos', 'seguridadSocial', 'cuotaAutonomo', 'indemnizaciones', 'dietas', 'prevision', 'otrosPersonal', 'manutencion', 'arrendamientos', 'reparaciones', 'suministros', 'profesionales', 'seguros', 'otrosServicios', 'financieros', 'tributos', 'amortizacionMaterial', 'amortizacionIntangible', 'insolvencias', 'otrosGastos', 'bienInversion', 'noGasto',
] as const
export type ConceptoLibro = (typeof CONCEPTOS)[number]

const GASTOS: [RegExp, ConceptoLibro][] = [
  [/^607/, 'otrosConsumos'], [/^60/, 'existencias'], [/^61/, 'menosExistencias'], [/^640/, 'sueldos'], [/^641/, 'indemnizaciones'], [/^642/, 'seguridadSocial'], [/^643/, 'prevision'], [/^64/, 'otrosPersonal'],
  [/^621/, 'arrendamientos'], [/^622/, 'reparaciones'], [/^628/, 'suministros'], [/^623/, 'profesionales'], [/^625/, 'seguros'], [/^62/, 'otrosServicios'], [/^66/, 'financieros'], [/^630/, 'noGasto'], [/^63/, 'tributos'],
  [/^680/, 'amortizacionIntangible'], [/^68/, 'amortizacionMaterial'], [/^(650|694)/, 'insolvencias'], [/^6/, 'otrosGastos'], [/^2/, 'bienInversion'],
]
/** Fianzas, anticipos y gastos pagados por adelantado aún no son gasto. */
export const conceptoGasto = (cuenta: string): ConceptoLibro => GASTOS.find(([r]) => r.test(cuenta))?.[1] ?? 'noGasto'
const INGRESOS: [RegExp, ConceptoLibro][] = [[/^70/, 'explotacion'], [/^(740|747)/, 'subvenciones'], [/^746/, 'subvencionesCapital'], [/^71/, 'masExistencias']]
export const conceptoIngreso = (cuenta: string): ConceptoLibro => INGRESOS.find(([r]) => r.test(cuenta))?.[1] ?? 'otrosIngresos'
/** Lo que no cuenta en el rendimiento de la actividad, aunque esté anotado. */
export const cuenta = (c: ConceptoLibro) => !['noIngreso', 'noGasto', 'bienInversion'].includes(c)

export type FilaLibro = {
  id: string; /** Pantalla del documento, desde la empresa. */ href: string | null; /** El propio: F-27-0001 o G27-0001. */ numero: string; /** El de la factura del proveedor. */ suyo: string | null; fecha: string; fechaOperacion: string | null
  nombre: string | null; nif: string | null; concepto: ConceptoLibro; detalle: string; base: bigint; /** Vacío si no lleva IVA. */ pct: string | null; cuota: bigint; recargo: bigint; retencionPct: string | null; retencion: bigint; /** Lo que cuenta como ingreso o gasto. */ importe: bigint; /** Anotado a mano: se puede quitar. */ quitar?: boolean
}
export type Suma = { base: bigint; cuota: bigint; recargo: bigint; retencion: bigint; importe: bigint }
export const sumarFilas = (f: FilaLibro[]): Suma => ({ base: sumar(f.map((x) => x.base)), cuota: sumar(f.map((x) => x.cuota)), recargo: sumar(f.map((x) => x.recargo)), retencion: sumar(f.map((x) => x.retencion)), importe: sumar(f.map((x) => x.importe)) })
/** Totales de cada trimestre y del año (artículo 9.1 de la Orden HAC/773/2019). */
export const porTrimestre = (f: FilaLibro[]) => [1, 2, 3, 4].map((n) => sumarFilas(f.filter((x) => Math.ceil(Number(x.fecha.slice(5, 7)) / 3) === n)))
