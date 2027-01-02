import { repartir, sumar } from '@/modulos/dinero/calculo'
import { deducibleDe, type LineaImporte } from '@/modulos/compras/calculo'
import type { Regimen, TipoEmpleado } from '@/modulos/compras/tipos'
import { clave, type Reparto } from '@/modulos/etiquetas/calculo'
import type { Grupo } from '@/modulos/ventas/calculo'
import type { MedioCobro, Motivo, TipoLinea } from '@/modulos/ventas/tipos'

export type ApunteNuevo = { cuenta: string; debe: bigint; haber: bigint; /** A qué etiquetas va. */ reparto?: Reparto }

/** Cuentas del cuadro oficial que usan los asientos automáticos. */
export const RAIZ = { clientes: '430', retenciones: '473', ventas: '700', servicios: '705', iva: '477', banco: '572', caja: '570', prontoPago: '706', devoluciones: '708', rappels: '709', suplidos: '440', proveedores: '400', acreedores: '410', inmovilizado: '523', inmovilizadoLargo: '173', soportado: '472', practicadas: '4751', viajes: '629', empleado: '465', socio: '551', titular: '550', tarjeta: '5201', prestamo: '5200', prestamoLargo: '170', intereses: '662', comisiones: '626', capital: '100', ivaFavor: '4700', ivaPagar: '4750', impuesto: '6300', impuestoPagar: '4752', impuestoDevolver: '4709', resultado: '129', capitalTitular: '102', mercaderias: '300' } as const

/** «705» con 8 cifras es 70500000. Con número, 43000001. */
export function subcuenta(raiz: string, longitud: number, numero = 0) {
  const cola = String(numero).padStart(longitud - raiz.length, '0')
  if (raiz.length + cola.length !== longitud) throw new Error(`No caben más subcuentas en ${raiz}`)
  return raiz + cola
}

/** Un importe negativo en un lado es uno positivo en el otro. Los de cero no se apuntan. */
export function apunte(cuenta: string, lado: 'debe' | 'haber', importe: bigint, reparto?: Reparto): ApunteNuevo[] {
  if (importe === 0n) return []
  const alDebe = (lado === 'debe') === importe > 0n
  const v = importe < 0n ? -importe : importe
  return [{ cuenta, debe: alDebe ? v : 0n, haber: alDebe ? 0n : v, ...(reparto?.length ? { reparto } : {}) }]
}

type LineaIngreso = { tipo?: TipoLinea; importe: bigint; reparto: Reparto }
export function asientoFactura(f: { grupos: Grupo[]; cuotaRetencion: bigint; suplidos: bigint; total: bigint; /** Solo si alguna lleva etiquetas: cada reparto distinto va en su apunte. */ lineas?: LineaIngreso[] }, cuentas: { cliente: string; retenciones: string; ventas: string; servicios: string; iva: string; recargo?: string; suplidos?: string }) {
  const ingreso = (cuenta: string, tipo: 'producto' | 'servicio') => {
    const total = sumar(f.grupos.map((g) => g.ingresos[tipo])), grupos = [...Map.groupBy((f.lineas ?? []).filter((l) => (l.tipo ?? 'servicio') === tipo), (l) => clave(l.reparto)).values()]
    if (!grupos.length) return apunte(cuenta, 'haber', total)
    const partes = repartir(total, grupos.map((g) => sumar(g.map((l) => l.importe))))
    return grupos.flatMap((g, i) => apunte(cuenta, 'haber', partes[i]!, g[0]!.reparto))
  }
  return [
    ...apunte(cuentas.cliente, 'debe', f.total),
    ...apunte(cuentas.retenciones, 'debe', f.cuotaRetencion),
    ...ingreso(cuentas.ventas, 'producto'),
    ...ingreso(cuentas.servicios, 'servicio'),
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

/** Contra qué cuenta va una compra, según en qué se ha gastado: bienes que duran años, mercancía o servicios. */
export const raizProveedor = (cuenta: string, aMasDeUnAnio = false) => (cuenta.startsWith('2') ? (aMasDeUnAnio ? RAIZ.inmovilizadoLargo : RAIZ.inmovilizado) : cuenta.startsWith('60') ? RAIZ.proveedores : RAIZ.acreedores)

/** Dónde queda lo que se debe a quien ha adelantado dinero: el personal, un socio o administrador, o el titular si es autónomo. */
export const raizEmpleado = (x: TipoEmpleado) => RAIZ[x]

/** Como se escribe un asiento: primero el Debe. */
const ordenar = (x: ApunteNuevo[]) => [...x.filter((a) => a.debe), ...x.filter((a) => !a.debe)]

/** El IVA que no se puede deducir aumenta el gasto. Con inversión del sujeto pasivo, el IVA se apunta a los dos lados. */
export function asientoGasto(g: { lineas: (LineaImporte & { cuenta: string; reparto?: Reparto })[]; regimen: Regimen; cuotaRetencion: bigint; total: bigint }, cuentas: { proveedor: string; soportado: string; repercutido: string; retenciones: string }) {
  const coste = (l: LineaImporte) => l.base + l.cuota - deducibleDe(l)
  return ordenar([
    ...[...Map.groupBy(g.lineas, (l) => `${l.cuenta}|${clave(l.reparto ?? [])}`).values()].flatMap((x) => apunte(x[0]!.cuenta, 'debe', sumar(x.map(coste)), x[0]!.reparto)),
    ...apunte(cuentas.soportado, 'debe', sumar(g.lineas.map(deducibleDe))),
    ...apunte(cuentas.proveedor, 'haber', g.total),
    ...apunte(cuentas.retenciones, 'haber', g.cuotaRetencion),
    ...(g.regimen === 'nacional' ? [] : apunte(cuentas.repercutido, 'haber', sumar(g.lineas.map((l) => l.cuota)))),
  ])
}
/** Con importe negativo, dinero que devuelve el proveedor. */
export const asientoPago = (importe: bigint, cuentas: { tesoreria: string; proveedor: string }) => ordenar([...apunte(cuentas.proveedor, 'debe', importe), ...apunte(cuentas.tesoreria, 'haber', importe)])
