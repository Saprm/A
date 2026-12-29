import type { Resultado } from '@/componentes/formulario'
import { revisarNif } from '@/modulos/nif/calculo'
import { conErrores } from '@/modulos/sesion/acciones'
import { t } from '@/textos'
import type { DatosEmpresa } from './esquema'

/** Un NIF dudoso no se bloquea: se avisa y la persona confirma que lo ha mirado. */
export function controlDudoso(v: DatosEmpresa, datos: FormData): Resultado | null {
  if (!v.nif || revisarNif(v.nif, v.tipo) !== 'dudoso' || datos.get('nifConfirmado') === v.nif) return null
  const r = conErrores(datos, { nif: t('nif.dudoso') })
  return { ...r, valores: { ...r.valores, nif: v.nif, nifDudoso: v.nif } }
}
