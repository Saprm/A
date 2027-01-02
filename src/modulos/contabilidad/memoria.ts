import type { TipoEmpresa } from '@/modulos/empresas/tipos'

/**
 * Contenido de la memoria de pymes: los diez apartados de la tercera parte del Plan General de Contabilidad de Pymes (RD 1515/2007)
 * y el periodo medio de pago a proveedores (disposición adicional tercera de la Ley 15/2010).
 */
export const CAMPOS = [
  'objeto', 'registro',
  'imagen', 'principios', 'incertidumbre', 'comparacion', 'partidas', 'criterios', 'errores',
  'n_intangible', 'n_material', 'n_inmobiliarias', 'n_permutas', 'n_financieros', 'n_propias', 'n_existencias', 'n_divisa', 'n_impuesto', 'n_ingresos', 'n_provisiones', 'n_subvenciones', 'n_conjuntos', 'n_vinculadas',
  'i_arrendamientos', 'f_valor', 'f_grupo', 'p_garantias', 'p_impagos', 'k_propias', 'h_otra', 'v_operaciones', 'v_administradores',
  'o_empleados', 'o_acuerdos', 'o_excepcionales', 'o_compromisos', 'o_posteriores',
  'firma_lugar', 'firma_fecha', 'firma_nombres',
] as const
export type CampoMemoria = (typeof CAMPOS)[number]
export type TablaMemoria = 'inmovilizado' | 'financieros' | 'vencimientos' | 'propios' | 'impuesto' | 'pagoProveedores'
export type Apartado = { id: string; campos: CampoMemoria[]; tabla?: TablaMemoria }

const APARTADOS: Apartado[] = [
  { id: 'm1', campos: ['objeto', 'registro'] },
  { id: 'm2', campos: ['imagen', 'principios', 'incertidumbre', 'comparacion', 'partidas', 'criterios', 'errores'] },
  { id: 'm3', campos: ['n_intangible', 'n_material', 'n_inmobiliarias', 'n_permutas', 'n_financieros', 'n_propias', 'n_existencias', 'n_divisa', 'n_impuesto', 'n_ingresos', 'n_provisiones', 'n_subvenciones', 'n_conjuntos', 'n_vinculadas'] },
  { id: 'm4', campos: ['i_arrendamientos'], tabla: 'inmovilizado' },
  { id: 'm5', campos: ['f_valor', 'f_grupo'], tabla: 'financieros' },
  { id: 'm6', campos: ['p_garantias', 'p_impagos'], tabla: 'vencimientos' },
  { id: 'm7', campos: ['k_propias'], tabla: 'propios' },
  { id: 'm8', campos: ['h_otra'], tabla: 'impuesto' },
  { id: 'm9', campos: ['v_operaciones', 'v_administradores'] },
  { id: 'm10', campos: ['o_empleados', 'o_acuerdos', 'o_excepcionales', 'o_compromisos', 'o_posteriores'], tabla: 'pagoProveedores' },
  { id: 'firma', campos: ['firma_lugar', 'firma_fecha', 'firma_nombres'] },
]
const SOLO_SOCIEDAD: string[] = ['registro', 'n_propias', 'n_impuesto', 'k_propias', 'v_administradores', 'impuesto', 'pagoProveedores']

/** Los que tocan a cada empresa: un autónomo no tiene participaciones, administradores ni impuesto de sociedades. */
export const apartadosDe = (tipo: TipoEmpresa): Apartado[] => (tipo !== 'autonomo' ? APARTADOS : APARTADOS.map(({ tabla, ...x }) => ({ ...x, campos: x.campos.filter((c) => !SOLO_SOCIEDAD.includes(c)), ...(tabla && !SOLO_SOCIEDAD.includes(tabla) ? { tabla } : {}) })).filter((x) => x.campos.length))

/** Lo que no lleva texto de ejemplo: solo lo sabe la empresa. */
const SIN_EJEMPLO: CampoMemoria[] = ['objeto', 'registro', 'o_empleados', 'firma_lugar', 'firma_fecha', 'firma_nombres']
/** «No tenemos nada de esto» solo se propone si las cuentas lo confirman. Las normas de valoración tienen además un texto para cuando sí lo hay. */
const SEGUN: Partial<Record<CampoMemoria, RegExp>> = {
  n_intangible: /^20/, n_material: /^2[13]/, n_inmobiliarias: /^22/, n_propias: /^10[89]/, n_existencias: /^3/, n_provisiones: /^(14|529|499)/, n_subvenciones: /^(13[0-2]|74)/, n_divisa: /^[67]68/,
  i_arrendamientos: /^(174|524)/, f_grupo: /^(24|53)/, k_propias: /^10[89]/, o_excepcionales: /^([67]78|74|13[0-2])/, v_operaciones: /^(55[12]|24|53|16|51)/,
}
/** Con esto en las cuentas no se propone nada: cada caso se explica de una manera. */
const SIN_TEXTO_SI_HAY: CampoMemoria[] = ['n_inmobiliarias', 'n_propias', 'n_provisiones', 'n_divisa', 'i_arrendamientos', 'f_grupo', 'k_propias', 'o_excepcionales', 'v_operaciones']

/** Qué ejemplo se ofrece: el normal, el de «no hay nada de esto» o ninguno. */
export function ejemplo(campo: CampoMemoria, cuentas: string[]): 'si' | 'no' | null {
  if (SIN_EJEMPLO.includes(campo)) return null
  const r = SEGUN[campo]
  if (!r) return 'si'
  if (!cuentas.some((x) => r.test(x))) return 'no'
  return SIN_TEXTO_SI_HAY.includes(campo) ? null : 'si'
}

/** Nota de la memoria a la que remite cada línea del balance y de la cuenta de resultados. */
export const NOTAS: Record<string, string> = { anc1: '4', anc2: '4', anc3: '4', anc4: '5', anc5: '5', pnc2: '6', pnc3: '6', pc2: '6', pc3: '6', pn1: '7', pn18: '7', r17: '8' }

// ─── Aplicación del resultado (artículos 273 y 274 de la Ley de Sociedades de Capital) ───

export type Reparto = { legal: bigint; perdidas: bigint; dividendos: bigint; voluntarias: bigint }
export type BaseReparto = { resultado: bigint; capital: bigint; reservaLegal: bigint; perdidasAnteriores: bigint }

/** El 10 % del beneficio, hasta que la reserva llegue al 20 % del capital. Redondeado hacia arriba: nunca menos de lo que pide la ley. */
export function minimoLegal({ resultado, capital, reservaLegal }: BaseReparto) {
  const falta = (capital + 4n) / 5n - reservaLegal, decima = (resultado + 9n) / 10n
  return resultado <= 0n || falta <= 0n ? 0n : decima < falta ? decima : falta
}
/** Lo que se propone si nadie dice otra cosa: la reserva legal, las pérdidas de otros años y el resto, a reservas. */
export function repartoPropuesto(b: BaseReparto): Reparto {
  const legal = minimoLegal(b), queda = b.resultado > 0n ? b.resultado - legal : 0n, perdidas = b.perdidasAnteriores < queda ? b.perdidasAnteriores : queda
  return { legal, perdidas, dividendos: 0n, voluntarias: queda - perdidas }
}
