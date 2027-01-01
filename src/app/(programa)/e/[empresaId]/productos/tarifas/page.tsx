import { Tags } from 'lucide-react'
import Link from '@/componentes/enlace'
import { celda, Th, Vacio } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { cx, Panel } from '@/componentes/ui'
import { numero } from '@/modulos/dinero/calculo'
import { exigirArea } from '@/modulos/sesion/servicio'
import { listarTarifas } from '@/modulos/tarifas/servicio'
import { t } from '@/textos'
import { NuevaTarifa } from './controles'

export const metadata = { title: t('tarifas.titulo') }

export default async function Tarifas({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { contexto, cambia } = await exigirArea(empresaId, 'productos')
  const filas = await listarTarifas(contexto), nueva = cambia && <NuevaTarifa empresaId={empresaId} />
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={t('tarifas.titulo')} texto={t('tarifas.texto')} ayuda={t('tarifas.ayuda')}>{filas.length > 0 && nueva}</Titulo>
      {!filas.length ? <Vacio Icono={Tags} titulo={t('tarifas.vacio')} texto={t('tarifas.ayuda')}>{nueva}</Vacio> : (
        <Panel><table className="w-full">
          <thead><tr><Th>{t('tarifas.nombre')}</Th><Th derecha>{t('tarifas.descuentoCorto')}</Th><Th derecha className="hidden sm:table-cell">{t('tarifas.precios')}</Th><Th derecha className="hidden sm:table-cell">{t('contactos.clientes')}</Th></tr></thead>
          <tbody className="divide-y divide-linea">{filas.map((x) => (
            <tr key={x.id} className="relative transition-colors duration-150 hover:bg-tinte/60"><td className={celda}><Link href={`/e/${empresaId}/productos/tarifas/${x.id}`} className="font-medium break-words after:absolute after:inset-0">{x.nombre}</Link></td>
              <td className={cx(celda, 'text-right tabular-nums')}>{numero(x.descuento)} %</td><td className={cx(celda, 'hidden text-right tabular-nums sm:table-cell')}>{x.precios}</td><td className={cx(celda, 'hidden text-right tabular-nums sm:table-cell')}>{x.clientes}</td></tr>
          ))}</tbody>
        </table></Panel>
      )}
    </div>
  )
}
