import { notFound } from 'next/navigation'
import { celda, Th } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { cx, Panel } from '@/componentes/ui'
import { numero, paraEditar } from '@/modulos/dinero/calculo'
import { exigirArea, exigirId } from '@/modulos/sesion/servicio'
import { obtenerTarifa } from '@/modulos/tarifas/servicio'
import { t } from '@/textos'
import { FormularioTarifa, PonerPrecio, QuitarPrecio, QuitarTarifa } from '../controles'

export const metadata = { title: t('tarifas.una') }

export default async function Tarifa({ params }: { params: Promise<{ empresaId: string; tarifaId: string }> }) {
  const { empresaId, tarifaId } = await params
  const { contexto, cambia } = await exigirArea(empresaId, 'productos')
  const x = await obtenerTarifa(contexto, exigirId(tarifaId))
  if (!x) notFound()
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={x.nombre} texto={t('tarifas.descuentoDe', { pct: numero(x.descuento) })} ayuda={t('tarifas.ayuda')} />
      {cambia && <Panel><FormularioTarifa empresaId={empresaId} id={x.id} inicial={{ nombre: x.nombre, descuento: paraEditar(x.descuento) }} /></Panel>}
      <Panel>
        <h2 className="text-lg font-semibold">{t('tarifas.precios')}</h2><p className="mt-1 mb-4 text-suave">{t('tarifas.preciosTexto')}</p>
        {cambia && <PonerPrecio empresaId={empresaId} tarifaId={x.id} />}
        {x.precios.length > 0 && <table className="mt-5 w-full">
          <thead><tr><Th>{t('tarifas.producto')}</Th><Th derecha className="hidden sm:table-cell">{t('tarifas.enCatalogo')}</Th><Th derecha>{t('tarifas.precio')}</Th>{cambia && <Th className="w-10"><span className="sr-only">{t('tarifas.quitar')}</span></Th>}</tr></thead>
          <tbody className="divide-y divide-linea">{x.precios.map((p) => <tr key={p.id}><td className={cx(celda, 'break-words')}>{p.nombre}</td><td className={cx(celda, 'hidden text-right text-suave tabular-nums sm:table-cell')}>{numero(p.catalogo, 2)} €</td><td className={cx(celda, 'text-right font-medium tabular-nums')}>{numero(p.precio, 2)} €</td>{cambia && <td className="text-right"><QuitarPrecio empresaId={empresaId} id={p.id} nombre={p.nombre} /></td>}</tr>)}</tbody>
        </table>}
      </Panel>
      {cambia && <div><QuitarTarifa empresaId={empresaId} id={x.id} nombre={x.nombre} /></div>}
    </div>
  )
}
