import { euros } from '@/modulos/dinero/calculo'
import { diasEntre, fecha, hoy } from '@/modulos/dinero/fechas'
import { ibanEnGrupos } from '@/modulos/iban'
import type { Previo } from '@/modulos/previos/servicio'
import type { Factura } from '@/modulos/ventas/servicio'
import type { Fiscal } from '@/modulos/ventas/tipos'
import { t } from '@/textos'

/** Texto propuesto. La persona lo lee, lo cambia si quiere y decide si lo envía. */
export type Propuesta = { asunto: string; email: string; whatsapp: string }

const parrafos = (...p: (string | null | false | undefined)[]) => p.filter(Boolean).join('\n\n')
const firma = (e: Fiscal) => t('mensajes.firma', { empresa: e.nombreComercial ?? e.razonSocial })
const comoPagar = (f: Pick<Factura, 'formaPago' | 'emisor' | 'codigo'>) => f.formaPago === 'transferencia' && f.emisor.iban && t('mensajes.transferencia', { iban: ibanEnGrupos(f.emisor.iban), codigo: f.codigo! })

export function mensajesFactura(f: Factura, dia: string, envios: { clase: string; creadoEn: Date }[]): { documento: Propuesta; recordatorio: Propuesta | null } {
  const empresa = f.emisor.nombreComercial ?? f.emisor.razonSocial, corrige = f.clase === 'rectificativa'
  const datos = { codigo: f.codigo!, empresa, fecha: fecha(f.fecha), total: euros(f.total), original: f.original?.codigo ?? '', vence: f.vence ? fecha(f.vence) : '' }
  const vence = !corrige && f.pendiente > 0n && f.vence && f.vence >= dia && t('mensajes.vence', datos)
  const pago = !corrige && f.pendiente > 0n && comoPagar(f)
  const cuerpo = (que: 'email' | 'whatsapp') => parrafos(t('mensajes.saludo'), [t(corrige ? `mensajes.${que}Rectificativa` : `mensajes.${que}Factura`, datos), vence].filter(Boolean).join(' '), pago, firma(f.emisor))
  const documento = { asunto: t(corrige ? 'mensajes.asuntoRectificativa' : 'mensajes.asuntoFactura', datos), email: cuerpo('email'), whatsapp: cuerpo('whatsapp') }
  if (corrige || f.pendiente <= 0n || !f.vence || f.vence >= dia) return { documento, recordatorio: null }
  // El segundo aviso ya no da por hecho que sea un despiste, y dice cuándo fue el anterior
  const anterior = envios.find((e) => e.clase === 'recordatorio')
  const x = { ...datos, pendiente: euros(f.pendiente), dias: diasEntre(f.vence, dia), anterior: anterior ? fecha(hoy(anterior.creadoEn)) : '' }
  const texto = parrafos(t('mensajes.saludo'), t(anterior ? 'mensajes.recordatorio2' : x.dias === 1 ? 'mensajes.recordatorioAyer' : 'mensajes.recordatorio', x), comoPagar(f), t(anterior ? 'mensajes.cierre2' : 'mensajes.cierre'), firma(f.emisor))
  return { documento, recordatorio: { asunto: t(anterior ? 'mensajes.asuntoRecordatorio2' : 'mensajes.asuntoRecordatorio', x), email: texto, whatsapp: texto } }
}

export function mensajesPrevio(d: Previo): { documento: Propuesta; recordatorio: null } {
  const datos = { documento: t(`mensajes.un_${d.clase}`), codigo: d.codigo!, empresa: d.emisor.nombreComercial ?? d.emisor.razonSocial, fecha: fecha(d.fecha), total: euros(d.total), limite: d.fechaLimite ? fecha(d.fechaLimite) : '' }
  const valido = d.fechaLimite && (d.clase === 'presupuesto' || d.clase === 'proforma') && t('mensajes.valido', datos)
  const cuerpo = (que: 'email' | 'whatsapp') => parrafos(t('mensajes.saludo'), [t(que === 'email' ? 'mensajes.emailPrevio' : 'mensajes.whatsappPrevio', datos), valido].filter(Boolean).join(' '), firma(d.emisor))
  return { documento: { asunto: t('mensajes.asuntoPrevio', { ...datos, clase: t(`clases.${d.clase}`) }), email: cuerpo('email'), whatsapp: cuerpo('whatsapp') }, recordatorio: null }
}
