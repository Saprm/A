import type { Revision } from '@/modulos/contabilidad/meses'
import { euros } from '@/modulos/dinero/calculo'
import { t } from '@/textos'

const abs = (x: bigint) => (x < 0n ? -x : x)
type Tarea = { texto: string; href: string }

/** Lo que falta por hacer entre dos días, con su enlace. Con la contabilidad simplificada no se habla de cuentas: no se ven. */
export function tareasDe(v: Revision, base: string, desde: string, hasta: string, simplificada = false): Tarea[] {
  const entre = `desde=${desde}&hasta=${hasta}`, conta = `${base}/contabilidad`
  return ([
    [v.gastos, t(v.gastos === 1 ? 'meses.unGasto' : 'meses.gastos', { n: v.gastos }), `${base}/compras/gastos?situacion=borrador&${entre}`],
    [v.ventas, t(v.ventas === 1 ? 'meses.unaFactura' : 'meses.facturas', { n: v.ventas }), `${base}/ventas/facturas?situacion=borrador&${entre}`],
    [v.sinDocumento, t(v.sinDocumento === 1 ? 'meses.unSinDocumento' : 'meses.sinDocumento', { n: v.sinDocumento }), `${base}/compras/gastos?${entre}`],
    ...(simplificada ? [] : v.raras.map((x) => [1, t('meses.rara', { cuenta: `${x.codigo} ${x.nombre}`, saldo: euros(x.saldo) }), `${conta}/mayor?cuenta=${x.codigo}`] as const)),
    [!simplificada && v.pendientes ? 1 : 0, t('meses.pendientes', { importe: euros(abs(v.pendientes)) }), `${conta}/mayor?cuenta=555`],
    [v.sinFicha, t(v.sinFicha === 1 ? 'meses.unaSinFicha' : 'meses.sinFicha', { n: v.sinFicha }), `${conta}/activos`],
    [v.activos, t(v.activos === 1 ? 'meses.unSinAmortizar' : 'meses.sinAmortizar', { n: v.activos }), `${conta}/activos`],
    [v.cuotas, t(v.cuotas === 1 ? 'meses.unaCuota' : 'meses.cuotas', { n: v.cuotas }), `${conta}/prestamos`],
    [!simplificada && v.ivaVentas ? 1 : 0, t('meses.ivaVentas', { importe: euros(abs(v.ivaVentas)) }), `${conta}/mayor?cuenta=477&${entre}`],
    [!simplificada && v.ivaCompras ? 1 : 0, t('meses.ivaCompras', { importe: euros(abs(v.ivaCompras)) }), `${conta}/mayor?cuenta=472&${entre}`],
  ] as [number, string, string][]).filter(([n]) => n).map(([, texto, href]) => ({ texto, href }))
}
