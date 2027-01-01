import { Repeat } from 'lucide-react'
import Link from '@/componentes/enlace'
import { Vacio } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { cx, estiloBoton, Panel, Pildora } from '@/componentes/ui'
import type { CADENCIAS } from '@/modulos/compras/tipos'
import { euros } from '@/modulos/dinero/calculo'
import { fecha } from '@/modulos/dinero/fechas'
import { puedeTodo } from '@/modulos/permisos/calculo'
import { generarRecurrentes, listarRecurrentes } from '@/modulos/recurrentes/servicio'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { Pausa, Quitar } from './controles'

export const metadata = { title: t('recurrentes.titulo') }

export default async function Recurrentes({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { contexto, rol } = await exigirArea(empresaId, 'gastos'), cambia = puedeTodo(rol, 'gastos')
  if (cambia) await generarRecurrentes(contexto)
  const lista = await listarRecurrentes(contexto), gastos = `/e/${empresaId}/compras/gastos`
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={t('recurrentes.titulo')} texto={t('recurrentes.texto')} ayuda={t('recurrentes.ayuda')} />
      {!lista.length ? <Vacio Icono={Repeat} titulo={t('recurrentes.vacio')} texto={t('recurrentes.vacioTexto')}><Link href={`${gastos}?situacion=pagada`} className={estiloBoton({ tono: 'principal' })}>{t('compras.gastos')}</Link></Vacio> : (
        <Panel><ul className="divide-y divide-linea">{lista.map((x) => {
          const nombre = x.proveedor ?? x.concepto ?? t('compras.sinProveedor')
          return (
            <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <Link href={`${gastos}/${x.gastoId}`} className={cx('min-w-0 flex-1 basis-48 rounded-lg transition-colors hover:text-principal', x.pausado && 'text-suave')}><span className="block font-medium break-words">{nombre}</span>{x.proveedor && x.concepto && <span className="block text-sm break-words text-suave">{x.concepto}</span>}</Link>
              <span className="text-sm text-suave">{t(`recurrentes.cada${x.cadaMeses as (typeof CADENCIAS)[number]}`)}{x.hasta && <span className="block">{t('recurrentes.ultimo', { fecha: fecha(x.hasta) })}</span>}</span>
              <span className="text-sm">{x.pausado ? <Pildora tono="neutro">{t('recurrentes.pausado')}</Pildora> : x.proxima ? <><span className="block text-suave">{t('recurrentes.proxima')}</span><span className="font-medium tabular-nums">{fecha(x.proxima)}</span></> : <Pildora tono="neutro">{t('recurrentes.terminado')}</Pildora>}</span>
              <span className="ml-auto font-semibold whitespace-nowrap tabular-nums">{euros(x.total)}</span>
              {cambia && <span className="flex items-center gap-1">{(x.proxima || x.pausado) && <Pausa empresaId={empresaId} id={x.id} pausado={x.pausado} />}<Quitar empresaId={empresaId} id={x.id} que={nombre} /></span>}
            </li>
          )
        })}</ul></Panel>
      )}
    </div>
  )
}
