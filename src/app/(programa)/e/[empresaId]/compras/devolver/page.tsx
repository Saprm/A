import { Car, HandCoins } from 'lucide-react'
import Link from '@/componentes/enlace'
import { Vacio } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { cx, estiloBoton, Panel } from '@/componentes/ui'
import { aEuros, euros, paraEditar, sumar } from '@/modulos/dinero/calculo'
import { hoy } from '@/modulos/dinero/fechas'
import { listarEmpleados, tiposPara } from '@/modulos/empleados/servicio'
import { exigirGastos } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { Devolver, Persona } from './controles'

export const metadata = { title: t('devolver.titulo') }

export default async function PorDevolver({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { contexto, empresa, cambia, todo } = await exigirGastos(empresaId)
  const lista = await listarEmpleados(contexto), total = sumar(lista.filter((x) => x.saldo > 0n).map((x) => x.saldo)), tipos = tiposPara(empresa.tipo), dia = hoy()
  const viaje = cambia && <Link href={`/e/${empresaId}/compras/gastos/nuevo?tipo=desplazamiento`} className={estiloBoton()}><Car size={16} aria-hidden />{t('menu.nuevoDesplazamiento')}</Link>
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={t('devolver.titulo')} texto={t(cambia && !todo ? 'devolver.textoYo' : 'devolver.texto')} ayuda={t('devolver.ayuda')}>{lista.length > 0 && <>{viaje}{todo && <Persona empresaId={empresaId} tipos={tipos} />}</>}</Titulo>
      {!lista.length ? <Vacio Icono={HandCoins} titulo={t('devolver.vacio')} texto={t('devolver.vacioTexto')}>{viaje}{todo && <Persona empresaId={empresaId} tipos={tipos} />}</Vacio> : (
        <Panel>
          {lista.length > 1 && total > 0n && <p className="mb-2 font-medium tabular-nums">{t('devolver.total', { importe: euros(total) })}</p>}
          <ul className="divide-y divide-linea">{lista.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <Link href={`/e/${empresaId}/compras/devolver/${x.id}`} className="min-w-0 flex-1 basis-40 rounded-lg transition-colors hover:text-principal"><span className="block font-medium break-words">{x.nombre}</span><span className="block text-sm text-suave">{t(`tiposEmpleado.${x.tipo}`)}</span></Link>
              <span className={cx('text-right tabular-nums', x.saldo ? 'font-semibold' : 'text-suave')}>{euros(x.saldo < 0n ? -x.saldo : x.saldo)}{x.saldo < 0n && <span className="block text-sm font-medium text-aviso">{t('devolver.deMas')}</span>}</span>
              {todo && <Devolver empresaId={empresaId} id={x.id} nombre={x.nombre} hoy={dia} saldo={euros(x.saldo)} sugerido={x.saldo > 0n ? paraEditar(aEuros(x.saldo), 2) : ''} />}
            </li>
          ))}</ul>
        </Panel>
      )}
    </div>
  )
}
