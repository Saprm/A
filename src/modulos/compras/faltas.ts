import { euros } from '@/modulos/dinero/calculo'
import { t } from '@/textos'

export type FaltaGasto = 'proveedor' | 'proveedorNif' | 'numero' | 'lineas' | 'cuenta' | 'total' | 'noCuadra' | 'duplicado' | 'fechaFutura' | 'impuesto' | 'regimenUe' | 'regimenEspana' | 'pagoFuturo' | 'empleado' | 'tarjeta' | 'tramos' | 'tramoDatos'

/** `diferencia`: lo que pone el documento menos lo que suman sus partes. */
export const textoFaltaGasto = (f: FaltaGasto, d: { diferencia: bigint }) => t(f === 'noCuadra' && d.diferencia < 0n ? 'faltasGasto.noCuadraMas' : `faltasGasto.${f}`, { diferencia: euros(d.diferencia < 0n ? -d.diferencia : d.diferencia) })
