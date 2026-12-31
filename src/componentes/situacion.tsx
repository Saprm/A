import type { Situacion } from '@/modulos/ventas/tipos'
import { t } from '@/textos'
import { Pildora } from './ui'

const TONO = { borrador: 'neutro', pendiente: 'neutro', parcial: 'aviso', vencida: 'error', cobrada: 'correcto', devolver: 'aviso', rectificada: 'neutro', corrige: 'neutro' } as const
export const Estado = ({ s }: { s: Situacion }) => <Pildora tono={TONO[s]}>{t(`situaciones.${s}`)}</Pildora>
