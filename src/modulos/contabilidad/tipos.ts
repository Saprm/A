// Aparte del servicio, para poder usarlos en el navegador
/** Importes en euros, como los escribe la persona. */
export type ApuntePlantilla = { cuenta: string; debe: string; haber: string }
export type CuentaOpcion = { codigo: string; nombre: string; /** Su número en el cuadro oficial. */ raiz: string; usos: number }
