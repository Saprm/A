import { D } from '@/modulos/dinero/calculo'
import type { GrupoEtiquetas, Reparto } from './tipos'

export type { Reparto }
/** Dos repartos iguales dan la misma clave, estén en el orden que estén. */
export const clave = (r: Reparto) => r.map((x) => `${x.etiqueta}:${new D(x.pct)}`).sort().join('|')

/** Los grupos en los que los porcentajes no suman 100. */
export function gruposQueNoSuman(r: Reparto, grupos: GrupoEtiquetas[]) {
  return grupos.filter((g) => {
    const suyas = r.filter((x) => g.etiquetas.some((e) => e.id === x.etiqueta))
    return suyas.length > 0 && !suyas.reduce((s, x) => s.plus(x.pct), new D(0)).eq(100)
  })
}
