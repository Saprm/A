import { createHash } from 'node:crypto'

/**
 * Huella de los registros de facturación, según la Orden HAC/1177/2024 y las especificaciones de la AEAT.
 * Una prueba la compara con el ejemplo oficial.
 */
export const huella = (campos: [string, string][]) =>
  createHash('sha256').update(campos.map(([k, v]) => `${k}=${v.trim()}`).join('&'), 'utf8').digest('hex').toUpperCase()

/** 31-12-2026 */
export const fechaRegistro = (iso: string) => iso.split('-').reverse().join('-')
export const importeRegistro = (centimos: bigint) => {
  const s = (centimos < 0n ? -centimos : centimos).toString().padStart(3, '0')
  return `${centimos < 0n ? '-' : ''}${s.slice(0, -2)}.${s.slice(-2)}`
}

/** Fecha y hora con el huso de España: 2026-12-31T18:05:09+01:00 */
export function momentoConHuso(d: Date) {
  const local = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'medium' }).format(d).replace(' ', 'T')
  const minutos = Math.round((Date.parse(`${local}Z`) - Math.floor(d.getTime() / 1000) * 1000) / 60_000)
  return `${local}+${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`
}

export type DatosAlta = { IDEmisorFactura: string; NumSerieFactura: string; FechaExpedicionFactura: string; TipoFactura: string; CuotaTotal: string; ImporteTotal: string; FechaHoraHusoGenRegistro: string }

export const huellaAlta = (d: DatosAlta, anterior: string) => huella([
  ['IDEmisorFactura', d.IDEmisorFactura], ['NumSerieFactura', d.NumSerieFactura], ['FechaExpedicionFactura', d.FechaExpedicionFactura],
  ['TipoFactura', d.TipoFactura], ['CuotaTotal', d.CuotaTotal], ['ImporteTotal', d.ImporteTotal],
  ['Huella', anterior], ['FechaHoraHusoGenRegistro', d.FechaHoraHusoGenRegistro],
])

export const huellaEvento = (e: { tipo: string; detalle: string | null; generadoEn: string }, anterior: string) =>
  huella([['TipoEvento', e.tipo], ['Detalle', e.detalle ?? ''], ['HuellaEvento', anterior], ['FechaHoraHusoGenEvento', e.generadoEn]])
