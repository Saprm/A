import type { ReactNode } from 'react'
import { euros, importe, numero } from '@/modulos/dinero/calculo'
import { PAISES } from '@/modulos/paises'
import type { Factura } from '@/modulos/ventas/servicio'
import { descuentosDe } from '@/modulos/ventas/textos'
import type { Fiscal, TipoLinea } from '@/modulos/ventas/tipos'
import { t } from '@/textos'
import { cx } from './ui'

// Partes que se ven igual en una factura y en un presupuesto, pedido o albarán

export const Persona = ({ p }: { p: Fiscal }) => <>{p.razonSocial}<span className="block text-suave">{p.nif}</span><span className="block text-suave">{[p.direccion, `${p.codigoPostal ?? ''} ${p.municipio ?? ''}`.trim(), p.pais && p.pais !== 'ES' ? PAISES[p.pais] : null].filter(Boolean).join(', ')}</span></>

type Linea = { id: string; tipo: TipoLinea; concepto: string; cantidad: string; precio: string; descuento: string; ivaPct: string; importe: bigint }
export function TablaLineas<L extends Linea>({ lineas, nota }: { lineas: L[]; /** Algo más que decir de cada línea. */ nota?: (l: L) => ReactNode }) {
  const celdas = 'py-2 pl-3 text-right first:pl-0 first:text-left align-top'
  return (
    <div className="mt-5 overflow-x-auto" tabIndex={0} role="region" aria-label={t('ventas.lineas')}>
      <table className="w-full">
        <thead className="text-sm text-suave"><tr>{[t('ventas.concepto'), t('ventas.cantidad'), t('ventas.precio'), t('ventas.descuento'), t('ventas.iva'), t('ventas.importe')].map((x, i) => <th key={x} scope="col" className={cx(celdas, i > 0 && i < 5 && 'max-sm:hidden', 'border-b border-linea font-medium whitespace-nowrap')}>{x}</th>)}</tr></thead>
        <tbody className="divide-y divide-linea">{lineas.map((l) => <tr key={l.id}><td className={cx(celdas, 'break-words whitespace-pre-line sm:min-w-40')}>{l.concepto}{nota && <span className="block text-sm text-suave">{nota(l)}</span>}<span className="block text-sm text-suave sm:hidden">{t(l.tipo === 'suplido' ? 'ventas.detalleSuplido' : Number(l.descuento) ? 'ventas.detalleDto' : 'ventas.detalle', { cantidad: numero(l.cantidad), precio: numero(l.precio, 2), dto: numero(l.descuento), iva: numero(l.ivaPct) })}</span></td><td className={cx(celdas, 'max-sm:hidden')}>{numero(l.cantidad)}</td><td className={cx(celdas, 'max-sm:hidden')}>{numero(l.precio, 2)}</td><td className={cx(celdas, 'max-sm:hidden')}>{Number(l.descuento) ? `${numero(l.descuento)} %` : ''}</td><td className={cx(celdas, 'whitespace-nowrap max-sm:hidden')}>{l.tipo === 'suplido' ? t('tiposLinea.suplido') : `${numero(l.ivaPct)} %`}</td><td className={celdas}>{importe(l.importe)}</td></tr>)}</tbody>
      </table>
    </div>
  )
}

/** Descuentos, bases, cuotas y retención. */
export const Desglose = ({ d: f }: { d: Pick<Factura, 'descuento' | 'tipoDescuento' | 'base' | 'cuotaIva' | 'preciosConIva' | 'desglose' | 'cuotaRetencion' | 'retencionPct' | 'suplidos'> & { lineas: Omit<Factura['lineas'][number], 'reparto'>[] } }) => (
  <dl className="flex flex-col gap-1.5 tabular-nums">{([
    ...descuentosDe(f), ...f.desglose.flatMap((g) => [[t('ventas.baseDe', { iva: g.nombre }), BigInt(g.base)], ...(g.mencion ? [] : [[g.nombre, BigInt(g.cuota)]]), ...(g.recargo ? [[t('ventas.recargo', { pct: numero(g.recargoPct!) }), BigInt(g.recargo)]] : [])]), ...(f.cuotaRetencion ? [[t('ventas.retencionDe', { pct: numero(f.retencionPct) }), -f.cuotaRetencion]] : []), ...(f.suplidos ? [[t('ventas.suplidos'), f.suplidos]] : []),
  ] as [string, bigint][]).map(([k, v], i) => <div key={i} className="flex justify-between gap-4"><dt className="text-suave">{k}</dt><dd>{euros(v)}</dd></div>)}</dl>
)
