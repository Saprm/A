import { avisarDeSalida } from '@/componentes/salida'

/** Next avisa aquí cuando empieza a cambiar de página. */
export function onRouterTransitionStart(url: string) {
  avisarDeSalida(url)
}
