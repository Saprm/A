import { CreditCard } from 'lucide-react'
import Link from '@/componentes/enlace'
import { Vacio } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { cx, Panel, Pildora } from '@/componentes/ui'
import { listarTarjetas } from '@/modulos/compras/tarjetas'
import { aEuros, euros, paraEditar } from '@/modulos/dinero/calculo'
import { hoy } from '@/modulos/dinero/fechas'
import { puedeTodo, puedeVer } from '@/modulos/permisos/calculo'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { CambiarTarjeta, CobrarTarjeta, NuevaTarjeta } from './controles'

export const metadata = { title: t('tarjetas.titulo') }

export default async function Tarjetas({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { contexto, rol } = await exigirArea(empresaId, 'gastos'), cambia = puedeTodo(rol, 'gastos'), contable = puedeVer(rol, 'contabilidad')
  const lista = await listarTarjetas(contexto)
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={t('tarjetas.titulo')} texto={t('tarjetas.texto')} ayuda={t('tarjetas.ayuda')}>{cambia && lista.length > 0 && <NuevaTarjeta empresaId={empresaId} />}</Titulo>
      {!lista.length ? <Vacio Icono={CreditCard} titulo={t('tarjetas.vacio')} texto={t('tarjetas.vacioTexto')}>{cambia && <NuevaTarjeta empresaId={empresaId} />}</Vacio> : (
        <Panel><ul className="divide-y divide-linea">{lista.map((x) => (
          <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <span className={cx('min-w-0 flex-1 basis-44', !x.activa && 'text-suave')}><span className="block font-medium break-words">{x.nombre}</span>{contable && <Link href={`/e/${empresaId}/contabilidad/mayor?cuenta=${x.cuenta}`} className="rounded text-sm text-suave hover:text-principal hover:underline">{t('tarjetas.enCuenta', { cuenta: x.cuenta })}</Link>}</span>
            {!x.activa && <Pildora tono="neutro">{t('cuentas.inactiva')}</Pildora>}
            <span className="text-right"><span className="block text-sm text-suave">{t('tarjetas.debes')}</span><span className="font-semibold whitespace-nowrap tabular-nums">{euros(x.debe)}</span></span>
            {cambia && <span className="ml-auto flex items-center gap-1">{x.debe > 0n && <CobrarTarjeta empresaId={empresaId} id={x.id} nombre={x.nombre} debe={euros(x.debe)} sugerido={paraEditar(aEuros(x.debe), 2)} hoy={hoy()} />}<CambiarTarjeta empresaId={empresaId} id={x.id} nombre={x.nombre} activa={x.activa} /></span>}
          </li>
        ))}</ul></Panel>
      )}
    </div>
  )
}
