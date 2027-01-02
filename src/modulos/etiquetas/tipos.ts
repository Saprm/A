// Aparte del servicio, para poder usarlos en el navegador y en la base de datos
/** Qué parte de una línea o de un apunte va a cada etiqueta. Dentro de cada grupo usado, los porcentajes suman 100. */
export type Reparto = { etiqueta: string; pct: string }[]
export type GrupoEtiquetas = { id: string; nombre: string; etiquetas: { id: string; nombre: string; activa: boolean }[] }
