import { sumarDias, sumarMeses } from '@/modulos/dinero/fechas'

// Documentos que se hacen antes de la factura. Aparte del esquema, para poder usarlos en el navegador
export const CLASES_PREVIO = ['presupuesto', 'proforma', 'pedido', 'albaran', 'contrato'] as const
export type ClasePrevio = (typeof CLASES_PREVIO)[number]
/** Así se ven en la dirección de la página. */
export const RUTA_PREVIO = { presupuesto: 'presupuestos', proforma: 'proformas', pedido: 'pedidos', albaran: 'albaranes', contrato: 'contratos' } as const satisfies Record<ClasePrevio, string>
export const claseDeRuta = (ruta: string) => CLASES_PREVIO.find((c) => RUTA_PREVIO[c] === ruta)

/** Lo que decide la persona. El resto (caducado, servido, facturado) se deduce. */
export const ESTADOS_PREVIO = ['borrador', 'enviado', 'aceptado', 'rechazado', 'confirmado', 'cancelado', 'entregado', 'activo', 'pausado'] as const
export type EstadoPrevio = (typeof ESTADOS_PREVIO)[number]
/** Cómo queda al terminar el borrador. */
export const ESTADO_LISTO = { presupuesto: 'enviado', proforma: 'enviado', pedido: 'confirmado', albaran: 'entregado', contrato: 'activo' } as const satisfies Record<ClasePrevio, EstadoPrevio>

export const AVANCES = ['nada', 'parte', 'todo'] as const
export type Avance = (typeof AVANCES)[number]

export type Destino = Exclude<ClasePrevio, 'contrato'> | 'factura'
/** Presupuesto, pedido, albarán y factura, pudiendo saltar pasos. */
export const DESTINOS: Record<ClasePrevio, readonly Destino[]> = {
  presupuesto: ['pedido', 'albaran', 'factura', 'proforma'], proforma: ['pedido', 'albaran', 'factura'], pedido: ['albaran', 'factura', 'proforma'], albaran: ['factura'],
  // Hace sus facturas solo, en su fecha
  contrato: [],
}
/** Estados desde los que se puede pasar a otro documento. */
export const CONVERTIBLES: readonly EstadoPrevio[] = ['enviado', 'aceptado', 'confirmado', 'entregado']

export const SITUACIONES_PREVIO = {
  presupuesto: ['borrador', 'enviado', 'aceptado', 'rechazado', 'caducado', 'facturado'], proforma: ['borrador', 'enviado', 'caducado', 'facturado'],
  pedido: ['borrador', 'confirmado', 'servido_parte', 'servido', 'cancelado'], albaran: ['borrador', 'entregado', 'facturado'],
  contrato: ['borrador', 'activo', 'por_renovar', 'pausado', 'terminado'],
} as const
export type SituacionPrevio = (typeof SITUACIONES_PREVIO)[ClasePrevio][number]

export function situacionPrevio(d: { clase: ClasePrevio; estado: EstadoPrevio; servido: Avance; facturado: Avance; fechaLimite: string | null; avisoDias?: number }, hoy: string): SituacionPrevio {
  if (d.estado === 'borrador' || d.estado === 'rechazado' || d.estado === 'cancelado') return d.estado
  if (d.clase === 'contrato') return d.estado === 'pausado' ? 'pausado' : d.fechaLimite && d.fechaLimite < hoy ? 'terminado' : porRenovar(d, hoy) ? 'por_renovar' : 'activo'
  if (d.clase === 'pedido') return d.servido === 'todo' ? 'servido' : d.servido === 'parte' ? 'servido_parte' : 'confirmado'
  if (d.facturado === 'todo') return 'facturado'
  // Uno aceptado ya no caduca
  if (d.clase !== 'albaran' && d.estado === 'enviado' && d.fechaLimite && d.fechaLimite < hoy) return 'caducado'
  return d.estado as SituacionPrevio
}

/** Cada cuántos meses se hace la factura de un contrato. */
export const PERIODOS = [1, 2, 3, 6, 12] as const

/** Primera fecha de cuota a partir de un día. Un contrato del 31 cobra el último día de los meses cortos. */
export function cuotaDesde(inicio: string, meses: number, desde: string) {
  for (let n = 0; ; n++) { const f = sumarMeses(inicio, n * meses); if (f >= desde) return f }
}

/** Se acerca el final y hay que decidir si se renueva. */
export const porRenovar = (d: { fechaLimite: string | null; avisoDias?: number }, hoy: string) => !!d.fechaLimite && sumarDias(d.fechaLimite, -(d.avisoDias ?? 0)) <= hoy

/** Qué significa la fecha límite de cada documento. */
export const textoLimite = (c: ClasePrevio) => (c === 'pedido' ? 'previos.entrega' : c === 'contrato' ? 'contratos.fin' : 'previos.valido')
