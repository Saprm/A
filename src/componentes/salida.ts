const AVISO = 'cuadra:salida'

export const avisarDeSalida = (url: string) => dispatchEvent(new CustomEvent(AVISO, { detail: new URL(url, location.href) }))

/** Llama a la función en cuanto se pide otra página, aunque tarde en llegar. Devuelve cómo dejar de escuchar. */
export function alSalir(hacer: (destino: URL) => void) {
  const oir = (e: Event) => hacer((e as CustomEvent<URL>).detail)
  addEventListener(AVISO, oir)
  return () => removeEventListener(AVISO, oir)
}
