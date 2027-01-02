// Aparte del servicio, para poder usarlos en el navegador
export const CLASES_PRESTAMO = ['prestamo', 'poliza'] as const
export type ClasePrestamo = (typeof CLASES_PRESTAMO)[number]
/** Cada cuántos meses se paga. */
export const CADA = [1, 3, 6, 12] as const
