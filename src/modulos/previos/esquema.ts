import { z } from 'zod'
import { esquemaBorrador, fecha } from '@/modulos/ventas/esquema'
import { CLASES_PREVIO } from './tipos'

export const esquemaPrevio = esquemaBorrador.omit({ clase: true, fechaOperacion: true }).extend({ clase: z.enum(CLASES_PREVIO), fechaLimite: fecha.nullable() })
export type EntradaPrevio = z.input<typeof esquemaPrevio>
export type DatosPrevio = z.output<typeof esquemaPrevio>
