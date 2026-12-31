import { euros } from '@/modulos/dinero/calculo'
import { fecha } from '@/modulos/dinero/fechas'
import { t } from '@/textos'

export type Falta = 'cliente' | 'clienteDatos' | 'empresaDatos' | 'lineas' | 'conceptos' | 'total' | 'fechaFutura' | 'fechaAnterior' | 'impuesto' | 'fechaOperacion'
  | 'nifIva' | 'fueraUe' | 'soloProductos' | 'soloServicios' | 'limiteTique' | 'ivaTique' | 'totalCero' | 'rectificaDemasiado' | 'rectificaFecha' | 'rectificaTarde' | 'soloSuplidos' | 'suplidosTique'

/** Límites de la factura simplificada, IVA incluido: artículo 4 del RD 1619/2012. */
export const LIMITE_TIQUE = { normal: 40000n, amplio: 300000n } as const
export const limiteTique = (amplio: boolean) => (amplio ? LIMITE_TIQUE.amplio : LIMITE_TIQUE.normal)

/** Lo que falta para emitir, dicho con sus datos. */
export const textoFalta = (cual: Falta, f: { serie: { ultimaFecha: string | null }; empresa: { tiqueAmplio: boolean }; original: { fecha: string } | null }) =>
  t(`faltas.${cual}`, { fecha: f.serie.ultimaFecha ? fecha(f.serie.ultimaFecha) : '', original: f.original ? fecha(f.original.fecha) : '', limite: euros(limiteTique(f.empresa.tiqueAmplio)) })
