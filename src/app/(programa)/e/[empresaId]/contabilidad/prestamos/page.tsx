import { Landmark, Plus } from 'lucide-react'
import Link from '@/componentes/enlace'
import { Vacio } from '@/componentes/listado'
import { Flecha } from '@/componentes/movimiento'
import { Titulo } from '@/componentes/pagina'
import { estiloBoton, Panel, Pildora } from '@/componentes/ui'
import { euros, numero } from '@/modulos/dinero/calculo'
import { fecha } from '@/modulos/dinero/fechas'
import { listarPrestamos } from '@/modulos/prestamos/servicio'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

export const metadata = { title: t('prestamos.titulo') }

export default async function Prestamos({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params, { contexto, cambia } = await exigirArea(empresaId, 'contabilidad'), base = `/e/${empresaId}/contabilidad/prestamos`, lista = await listarPrestamos(contexto)
  const nuevo = cambia && <Link href={`${base}/nuevo`} className={estiloBoton({ tono: 'principal' })}><Plus size={16} aria-hidden />{t('prestamos.nuevo')}</Link>
  return (
    <>
      <Titulo titulo={t('prestamos.titulo')} texto={t('prestamos.texto')} ayuda={t('prestamos.ayuda')}>{lista.length > 0 && nuevo}</Titulo>
      {!lista.length ? <Vacio Icono={Landmark} titulo={t('prestamos.vacio')} texto={t('prestamos.vacioTexto')}>{nuevo}</Vacio> : (
        <Panel><ul className="divide-y divide-linea">{lista.map((x) => (
          <li key={x.id}><Link href={`${base}/${x.id}`} className="group flex flex-wrap items-center gap-x-5 gap-y-1.5 py-3 transition-colors hover:text-principal">
            <span className="min-w-0 flex-1 basis-48"><span className="block font-medium break-words">{x.nombre}</span><span className="text-sm text-suave">{t(`clasesPrestamo.${x.clase}`)}, {t('prestamos.interes', { pct: numero(x.tipoInteres) })}{x.proxima ? `. ${t('prestamos.proxima')}: ${t('prestamos.proximaTexto', { importe: euros(x.proxima.capital + x.proxima.interes), fecha: fecha(x.proxima.fecha) })}` : x.clase === 'poliza' && x.vence ? `. ${t('prestamos.venceEl', { fecha: fecha(x.vence) })}` : ''}</span></span>
            {x.atrasadas > 0 && <Pildora tono="aviso">{t(x.atrasadas === 1 ? 'prestamos.unaAtrasada' : 'prestamos.atrasadas', { n: x.atrasadas })}</Pildora>}
            {x.clase === 'prestamo' && !x.proxima ? <Pildora tono="correcto">{t('prestamos.terminado')}</Pildora> : <span className="text-right"><span className="block text-sm text-suave">{t('prestamos.debes')}</span><span className="font-semibold whitespace-nowrap tabular-nums">{euros(x.pendiente)}</span></span>}<Flecha size={16} /></Link></li>
        ))}</ul></Panel>
      )}
    </>
  )
}
