import type { SituacionPrevio } from '@/modulos/previos/tipos'
import type { Situacion } from '@/modulos/ventas/tipos'
import { t } from '@/textos'
import { Pildora } from './ui'

const TONO = { borrador: 'neutro', pendiente: 'neutro', parcial: 'aviso', vencida: 'error', cobrada: 'correcto', devolver: 'aviso', rectificada: 'neutro', corrige: 'neutro' } as const
export const Estado = ({ s }: { s: Situacion }) => <Pildora tono={TONO[s]}>{t(`situaciones.${s}`)}</Pildora>

const TONO_PREVIO = {
  borrador: 'neutro', enviado: 'neutro', aceptado: 'correcto', rechazado: 'error', caducado: 'aviso', facturado: 'correcto', confirmado: 'neutro', servido_parte: 'aviso', servido: 'correcto', cancelado: 'error', entregado: 'aviso',
  activo: 'correcto', por_renovar: 'aviso', pausado: 'neutro', terminado: 'neutro',
} as const satisfies Record<SituacionPrevio, string>
/** De un presupuesto, proforma, pedido o albarán. */
export const EstadoDe = ({ s }: { s: SituacionPrevio }) => <Pildora tono={TONO_PREVIO[s]}>{t(`situacionesPrevio.${s}`)}</Pildora>
