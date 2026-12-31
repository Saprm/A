import { CircleCheck } from 'lucide-react'
import Link from 'next/link'
import { Flecha } from '@/componentes/movimiento'
import { Titulo } from '@/componentes/pagina'
import { estiloBoton, Panel } from '@/componentes/ui'
import { entorno } from '@/config/entorno'
import { avisosCopias, listarCopias } from '@/modulos/copias/servicio'
import { puedeTodo } from '@/modulos/permisos/calculo'
import { exigirEmpresa } from '@/modulos/sesion/servicio'
import { listarMiembros } from '@/modulos/usuarios/servicio'
import { fechaHora, fechaLarga, horaDelDia, t } from '@/textos'

export const metadata = { title: t('menu.inicio') }

export default async function Inicio({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { empresa: e, rol, usuario, contexto } = await exigirEmpresa(empresaId)
  const administra = puedeTodo(rol, 'ajustes')
  const verCopias = !!usuario.esPropietario && !entorno.demostracion
  const [personas, avisos, copias] = await Promise.all([
    administra ? listarMiembros(contexto) : null,
    verCopias ? avisosCopias() : [],
    verCopias ? listarCopias() : [],
  ])
  const ajustes = `/e/${empresaId}/ajustes/empresa`
  const pendientes = [
    ...(administra && !e.nif ? [[t('inicio.faltaNif'), ajustes]] : []),
    ...(administra && !(e.direccion && e.codigoPostal && e.municipio && e.provincia) ? [[t('inicio.faltaDomicilio'), ajustes]] : []),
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
