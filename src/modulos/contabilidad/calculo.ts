import { sumar } from '@/modulos/dinero/calculo'
import type { Grupo } from '@/modulos/ventas/calculo'
import type { MedioCobro, Motivo } from '@/modulos/ventas/tipos'

export type ApunteNuevo = { cuenta: string; debe: bigint; haber: bigint }

/** Cuentas del cuadro oficial que usan los asientos automáticos. */
export const RAIZ = { clientes: '430', retenciones: '473', ventas: '700', servicios: '705', iva: '477', banco: '572', caja: '570', prontoPago: '706', devoluciones: '708', rappels: '709', suplidos: '440' } as const

/** «705» con 8 cifras es 70500000. Con número, 43000001. */
export function subcuenta(raiz: string, longitud: number, numero = 0) {
  const cola = String(numero).padStart(longitud - raiz.length, '0')
  if (raiz.length + cola.length !== longitud) throw new Error(`No caben más subcuentas en ${raiz}`)
  return raiz + cola
}

/** Un importe negativo en un lado es uno positivo en el otro. Los de cero no se apuntan. */
function apunte(cuenta: string, lado: 'debe' | 'haber', importe: bigint): ApunteNuevo[] {
  if (importe === 0n) return []
  const alDebe = (lado === 'debe') === importe > 0n
  const v = importe < 0n ? -importe : importe
  return [{ cuenta, debe: alDebe ? v : 0n, haber: alDebe ? 0n : v }]
}

export function asientoFactura(f: { grupos: Grupo[]; cuotaRetencion: bigint; suplidos: bigint; total: bigint }, cuentas: { cliente: string; retenciones: string; ventas: string; servicios: string; iva: string; recargo?: string; suplidos?: string }) {
  return [
    ...apunte(cuentas.cliente, 'debe', f.total),
    ...apunte(cuentas.retenciones, 'debe', f.cuotaRetencion),
    ...apunte(cuentas.ventas, 'haber', sumar(f.grupos.map((g) => g.ingresos.producto))),
    ...apunte(cuentas.servicios, 'haber', sumar(f.grupos.map((g) => g.ingresos.servicio))),
    ...apunte(cuentas.iva, 'haber', sumar(f.grupos.map((g) => g.cuota))),
    ...(cuentas.suplidos ? apunte(cuentas.suplidos, 'haber', f.suplidos) : []),
    ...(cuentas.recargo ? apunte(cuentas.recargo, 'haber', sumar(f.grupos.map((g) => g.recargo))) : []),
  ]
}

/**
 * Dónde se apunta lo que se resta al corregir una factura (Plan General de Contabilidad, quinta parte).
 * Un error no es una devolución: se corrige en la misma cuenta de ventas.
 */
export const raizMotivo = (m: Motivo) => (m === 'pronto_pago' ? RAIZ.prontoPago : m === 'rappel' ? RAIZ.rappels : m === 'devolucion' || m === 'descuento' ? RAIZ.devoluciones : null)

/** El recargo va a la 477, en una subcuenta aparte: 47700001. */
export const NUMERO_RECARGO = 1

/** Con importe negativo, dinero que se devuelve: los lados se cambian. */
export const asientoCobro = (importe: bigint, cuentas: { tesoreria: string; cliente: string }) =>
  [...apunte(cuentas.tesoreria, 'debe', importe), ...apunte(cuentas.cliente, 'haber', importe)]

export const raizMedio = (m: MedioCobro) => (m === 'caja' ? RAIZ.caja : RAIZ.banco)
export const cuadra = (apuntes: ApunteNuevo[]) => sumar(apuntes.map((a) => a.debe)) === sumar(apuntes.map((a) => a.haber))
