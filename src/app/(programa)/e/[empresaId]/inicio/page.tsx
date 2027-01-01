import { ArrowDownRight, ArrowUpRight, CircleCheck, FileText, Plus } from 'lucide-react'
import { cookies } from 'next/headers'
import Link from '@/componentes/enlace'
import type { ReactNode } from 'react'
import { Flecha } from '@/componentes/movimiento'
import { Titulo } from '@/componentes/pagina'
import { cx, estiloBoton, Panel } from '@/componentes/ui'
import { entorno } from '@/config/entorno'
import { avisosCopias, listarCopias } from '@/modulos/copias/servicio'
import { D, euros, numero } from '@/modulos/dinero/calculo'
import { fecha } from '@/modulos/dinero/fechas'
import { porRecordar } from '@/modulos/envios/servicio'
import { puedeTodo, puedeVer } from '@/modulos/permisos/calculo'
import { contratosPorRenovar, generarCuotas } from '@/modulos/previos/servicio'
import { exigirEmpresa } from '@/modulos/sesion/servicio'
import { listarMiembros } from '@/modulos/usuarios/servicio'
import { resumenInicio } from '@/modulos/ventas/servicio'
import { fechaHora, fechaLarga, horaDelDia, t } from '@/textos'

import { leerTarjetas } from './orden'
import { Tarjetas } from './tarjetas'

export const metadata = { title: t('menu.inicio') }

export default async function Inicio({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { empresa: e, rol, usuario, contexto } = await exigirEmpresa(empresaId)
  const administra = puedeTodo(rol, 'ajustes')
  const verCopias = !!usuario.esPropietario && !entorno.demostracion
  if (puedeTodo(rol, 'ventas')) await generarCuotas(contexto)
  const [personas, resumen, avisos, copias, renovar, recordar] = await Promise.all([
    administra ? listarMiembros(contexto) : null,
    puedeVer(rol, 'ventas') ? resumenInicio(contexto) : null,
    verCopias ? avisosCopias() : [],
    verCopias ? listarCopias() : [],
    puedeTodo(rol, 'ventas') ? contratosPorRenovar(contexto).then((x) => x.filas) : [],
    puedeTodo(rol, 'ventas') ? porRecordar(contexto) : [],
  ])
  const facturas = `/e/${empresaId}/ventas/facturas`
  const ajustes = `/e/${empresaId}/ajustes/empresa`
  const pendientes = [
    ...(recordar.length > 1 ? [[t('inicio.recordarVarias', { n: recordar.length }), `${facturas}?situacion=vencida`]] : recordar.map((x) => [t('inicio.recordar', { codigo: x.codigo, cliente: x.cliente }), `${facturas}/${x.id}?recordar=si`])),
    ...(resumen?.cuotas ? [[t(resumen.cuotas === 1 ? 'inicio.unaCuota' : 'inicio.cuotas', { n: resumen.cuotas }), `${facturas}?situacion=borrador`]] : []),
    ...renovar.map((x) => [t('inicio.renovar', { codigo: x.codigo!, cliente: x.cliente ?? '', fecha: fecha(x.fechaLimite!) }), `/e/${empresaId}/ventas/contratos/${x.id}`]),
    ...(administra && !e.nif ? [[t('inicio.faltaNif'), ajustes]] : []),
    ...(administra && !(e.direccion && e.codigoPostal && e.municipio && e.provincia) ? [[t('inicio.faltaDomicilio'), ajustes]] : []),
    ...(administra && !e.iban ? [[t('inicio.faltaIban'), `/e/${empresaId}/ajustes/facturas`]] : []),
    ...(!usuario.twoFactorEnabled ? [[t('inicio.faltaDosPasos'), '/cuenta']] : []),
    ...avisos.map((a) => [t(`avisosCopias.${a}`), '/copias']),
  ] as [string, string][]
  const ahora = new Date()
  const hora = horaDelDia(ahora)
  const saludo = hora < 6 ? 'noche' : hora < 14 ? 'manana' : hora < 21 ? 'tarde' : 'noche'
  const dia = fechaLarga(ahora)
  const ultima = copias.find((c) => c.correcta)
  const datos = [[t('inicio.tipo'), t(`tipos.${e.tipo}`)], [t('inicio.nif'), e.nif ?? t('empresas.sinNif')], [t('inicio.rol'), t(`roles.${rol}`)], ...(personas ? [[t('inicio.personas'), String(personas.length)]] : [])] as [string, string][]
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={t(`inicio.${saludo}`, { nombre: usuario.name.split(' ')[0]! })} texto={dia.charAt(0).toUpperCase() + dia.slice(1)} ayuda={t('inicio.ayuda')} />
      {resumen && resumen.emitidas > 0 && <Tarjetas inicial={leerTarjetas((await cookies()).get('tarjetas')?.value)} contenido={{
        facturado: <Cifra titulo={t('inicio.facturadoMes')} nota={t('inicio.sinIva')} valor={resumen.facturado} antes={resumen.facturadoAntes} href={`${facturas}`} />,
        cobrado: <Cifra titulo={t('inicio.cobradoMes')} valor={resumen.cobrado} antes={resumen.cobradoAntes} href={`${facturas}?situacion=cobrada`} />,
        pendiente: <Cifra titulo={t('inicio.porCobrar')} valor={resumen.pendiente} href={`${facturas}?orden=pendiente`} />,
        vencido: <Cifra titulo={t('inicio.vencido')} valor={resumen.vencido} alerta={resumen.vencido > 0n} nota={resumen.vencidas ? (resumen.vencidas === 1 ? t('inicio.unaVencida') : t('inicio.nVencidas', { n: resumen.vencidas })) : undefined} href={`${facturas}?situacion=vencida`} />,
        vencidas: <Lista titulo={t('inicio.vencidas')} vacio={t('inicio.sinVencidas')} filas={resumen.listaVencidas} base={facturas} vencida />,
        proximos: <Lista titulo={t('inicio.proximos')} vacio={t('inicio.sinProximos')} filas={resumen.proximos} base={facturas} />,
      }} />}
      {resumen && !resumen.emitidas && puedeTodo(rol, 'ventas') && (
        <Panel className="flex flex-wrap items-center gap-4"><FileText size={26} className="text-principal" aria-hidden /><div className="min-w-0 flex-1 basis-60"><h2 className="text-lg font-semibold">{t('inicio.primeraTitulo')}</h2><p className="mt-1 text-suave">{t('inicio.primeraTexto')}</p></div>
          <Link href={`${facturas}/nueva`} className={estiloBoton({ tono: 'principal' })}><Plus size={16} aria-hidden />{t('inicio.nuevaFactura')}</Link></Panel>
      )}
      <div className="grid gap-5 lg:grid-cols-5">
        <section className="flex flex-col justify-between gap-8 rounded-panel bg-principal p-6 text-sobre-principal sm:p-6 lg:col-span-3">
          <div>
            <h2 className="text-lg">{t('inicio.empresaAbierta')}</h2>
            <p className="mt-1.5 text-2xl font-semibold tracking-tight text-balance break-words sm:text-3xl">{e.nombreComercial ?? e.razonSocial}</p>
            {e.nombreComercial && <p className="mt-2 text-lg">{e.razonSocial}</p>}
          </div>
          <dl className="flex flex-wrap gap-x-9 gap-y-4">{datos.map(([k, v]) => <div key={k}><dt className="text-sm">{k}</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums">{v}</dd></div>)}</dl>
        </section>
        <Panel className="lg:col-span-2">
          <h2 className="mb-2 text-lg font-semibold">{t('inicio.pendiente')}</h2>
          {pendientes.length === 0
            ? <p className="flex items-center gap-2.5 text-correcto"><CircleCheck size={17} aria-hidden />{t('inicio.nadaPendiente')}</p>
            : <ul className="divide-y divide-linea">{pendientes.map(([texto, href]) => <li key={texto}><Link href={href} className="group flex min-h-10 items-center gap-3 rounded-lg py-2.5 transition-colors duration-150 hover:text-principal"><span className="flex-1">{texto}</span><Flecha size={16} /></Link></li>)}</ul>}
        </Panel>
      </div>
      {verCopias && (
        <Panel className="flex flex-wrap items-center gap-4">
          <div className="min-w-0 flex-1 basis-60"><h2 className="text-lg font-semibold">{t('inicio.copias')}</h2><p className="mt-1 text-suave tabular-nums">{t('inicio.ultimaCopia')}: {ultima ? fechaHora(ultima.fecha) : t('inicio.nunca')}</p></div>
          <Link href="/copias" className={estiloBoton()}>{t('inicio.verCopias')}</Link>
        </Panel>
      )}
    </div>
  )
}

function Cifra({ titulo, nota, valor, antes, href, alerta }: { titulo: string; nota?: string; valor: bigint; /** Mes anterior hasta el mismo día. */ antes?: bigint; href: string; alerta?: boolean }) {
  let comparacion: ReactNode = null
  if (antes !== undefined) {
    const pct = antes > 0n ? new D((valor - antes).toString()).times(100).div(antes.toString()).toDecimalPlaces(0) : null
    const Icono = pct?.isNegative() ? ArrowDownRight : ArrowUpRight
    comparacion = !pct ? t('inicio.sinComparar') : pct.isZero() ? t('inicio.igual') : <><Icono size={15} className="mt-0.5 shrink-0" aria-hidden />{t(pct.isNegative() ? 'inicio.menos' : 'inicio.mas', { pct: numero(pct.abs()) })}</>
  }
  return (
    <Link href={href} className="flex h-full flex-col rounded-panel bg-panel p-5 pulsable-suave hover:bg-tinte">
      <span className="text-suave">{titulo}{nota && `, ${nota}`}</span><span className={cx('mt-1 text-2xl font-semibold tracking-tight whitespace-nowrap tabular-nums', alerta && 'text-error')}>{euros(valor)}</span>
      {comparacion && <span className="mt-1.5 flex items-start gap-1 text-sm text-suave">{comparacion}</span>}
    </Link>
  )
}

function Lista({ titulo, vacio, filas, base, vencida }: { titulo: string; vacio: string; filas: { id: string; codigo: string; cliente: string; vence: string; pendiente: bigint }[]; base: string; vencida?: boolean }) {
  return (
    <Panel className="h-full p-5 sm:p-5">
      <h3 className="font-semibold">{titulo}</h3>
      {!filas.length && <p className="mt-1.5 text-suave">{vacio}</p>}
      <ul className="divide-y divide-linea">{filas.map((f) => (
        <li key={f.id}><Link href={`${base}/${f.id}`} className="flex items-center gap-3 rounded py-2 transition-colors duration-150 hover:text-principal"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{f.cliente}</span><span className={cx('text-sm', vencida ? 'text-error' : 'text-suave')}>{f.codigo}. {t(vencida ? 'inicio.vencio' : 'inicio.vence', { fecha: fecha(f.vence) })}</span></span><span className="whitespace-nowrap tabular-nums">{euros(f.pendiente)}</span></Link></li>
      ))}</ul>
    </Panel>
  )
}
