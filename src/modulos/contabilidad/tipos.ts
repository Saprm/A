// Aparte del servicio, para poder usarlos en el navegador
/** Importes en euros, como los escribe la persona. */
export type ApuntePlantilla = { cuenta: string; debe: string; haber: string }
export type CuentaOpcion = { codigo: string; nombre: string; /** Su número en el cuadro oficial. */ raiz: string; usos: number }
/** Cómo tributa la sociedad. «otro» es un porcentaje que escribe la persona. */
export const REGIMENES_IS = ['micro', 'reducida', 'general', 'nueva', 'otro'] as const
export type RegimenIs = (typeof REGIMENES_IS)[number]
/** El cálculo del impuesto de sociedades, en céntimos. */
export type ImpuestoGuardado = { antes: string; ajustes: string; bases: string; regimen: RegimenIs; pct: string | null; deducciones: string; base: string; cuota: string; pagado: string }
export const PASOS_CIERRE = ['repaso', 'iva', 'amortizacion', 'existencias', 'deudas', 'impuesto', 'titular', 'cierre'] as const
export type PasoCierre = (typeof PASOS_CIERRE)[number]
/** Cada clase de existencias y la cuenta donde va lo que cambian en el año. */
export const EXISTENCIAS = { '300': '610', '310': '611', '320': '612', '330': '710', '340': '711', '350': '712', '360': '713' } as const
export type RaizExistencias = keyof typeof EXISTENCIAS
