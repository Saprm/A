const AVISO = 'cuadra:salida'

/** Next avisa dentro de su propio cambio de página, y lo que se pintara ahí esperaría al servidor: por eso se sale un momento. */
export const avisarDeSalida = (url: string) => { const destino = new URL(url, location.href); queueMicrotask(() => dispatchEvent(new CustomEvent(AVISO, { detail: destino }))) }

/** Llama a la función en cuanto se pide otra página, aunque tarde en llegar. Devuelve cómo dejar de escuchar. */
export function alSalir(hacer: (destino: URL) => void) {
  const oir = (e: Event) => hacer((e as CustomEvent<URL>).detail)
  addEventListener(AVISO, oir)
  return () => removeEventListener(AVISO, oir)
}
