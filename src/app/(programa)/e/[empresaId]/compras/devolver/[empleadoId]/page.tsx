import { ArrowLeft } from 'lucide-react'
import { notFound } from 'next/navigation'
import Link from '@/componentes/enlace'
import { Titulo } from '@/componentes/pagina'
import { cx, estiloBoton, Panel, Pildora } from '@/componentes/ui'
import { aEuros, euros, paraEditar } from '@/modulos/dinero/calculo'
import { fecha, hoy } from '@/modulos/dinero/fechas'
import { obtenerEmpleado, tiposPara } from '@/modulos/empleados/servicio'
import { exigirGastos, exigirId } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { AnularDevolucion, Devolver, Persona } from '../controles'

export const metadata = { title: t('devolver.titulo') }

export default async function PaginaPersona({ params }: { params: Promise<{ empresaId: string; empleadoId: string }> }) {
  const { empresaId, empleadoId } = await params
  const { contexto, empresa, todo } = await exigirGastos(empresaId)
  const e = await obtenerEmpleado(contexto, exigirId(empleadoId))
  if (!e) notFound()
  const tipos = [...new Set([e.tipo, ...(e.cuenta ? [] : tiposPara(empresa.tipo))])], sinSigno = (x: bigint) => euros(x < 0n ? -x : x)
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={e.nombre} texto={t(`tiposEmpleado.${e.tipo}`)} ayuda={t('devolver.ayuda')}>{todo && <><Persona empresaId={empresaId} tipos={tipos} actual={{ id: e.id, nombre: e.nombre, tipo: e.tipo }} /><Devolver empresaId={empresaId} id={e.id} nombre={e.nombre} hoy={hoy()} saldo={euros(e.saldo)} sugerido={e.saldo > 0n ? paraEditar(aEuros(e.saldo), 2) : ''} /></>}</Titulo>
      <div className="grid items-start gap-5 lg:grid-cols-3">
        <section className="rounded-panel bg-principal p-5 text-sobre-principal lg:order-last"><h2>{t(e.saldo < 0n ? 'devolver.deMas' : 'devolver.debe')}</h2><p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{sinSigno(e.saldo)}</p>{todo && e.cuenta && <p className="mt-2 text-sm">{t('devolver.cuenta')}: <span className="font-semibold tabular-nums">{e.cuenta}</span></p>}</section>
        <Panel className="lg:col-span-2">
          <h2 className="mb-1 text-lg font-semibold">{t('devolver.movimientos')}</h2>
          {!e.movimientos.length ? <p className="text-suave">{t('devolver.sinMovimientos')}</p> : <ul className="divide-y divide-linea">{e.movimientos.map((x) => {
            const que = <><span className="block font-medium break-words">{t(`devolver.${x.que}`)}</span><span className="block text-sm break-words text-suave">{fecha(x.fecha)}, {x.que === 'reembolso' ? t(x.texto === 'caja' ? 'medios.caja' : 'medios.banco') : x.texto}</span></>
            return (
              <li key={`${x.que}-${x.id}-${x.anulado}`} className="flex flex-wrap items-center gap-3 py-2.5">
                {x.que === 'reembolso' || x.ajeno ? <span className="min-w-0 flex-1 basis-40">{que}</span> : <Link href={`/e/${empresaId}/compras/gastos/${x.id}`} className="min-w-0 flex-1 basis-40 rounded-lg transition-colors hover:text-principal">{que}</Link>}
                <span className={cx('tabular-nums', x.anulado ? 'text-suave line-through' : x.importe < 0n && 'text-correcto')}>{euros(x.importe)}</span>
                {x.anulado ? <Pildora tono="aviso">{t('cobros.anulado')}</Pildora> : todo && x.que === 'reembolso' && <AnularDevolucion empresaId={empresaId} id={x.id} importe={sinSigno(x.importe)} />}
              </li>
            )
          })}</ul>}
        </Panel>
      </div>
      <p><Link href={`/e/${empresaId}/compras/devolver`} className={estiloBoton({ tono: 'discreto' })}><ArrowLeft size={16} aria-hidden />{t('devolver.volver')}</Link></p>
    </div>
  )
}
