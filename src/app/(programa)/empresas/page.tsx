import { Building2, Plus } from 'lucide-react'
import Link from '@/componentes/enlace'
import { Flecha } from '@/componentes/movimiento'
import { Titulo } from '@/componentes/pagina'
import { cx, estiloBoton, Panel, Pildora } from '@/componentes/ui'
import type { Rol } from '@/db/esquema'
import { listarEmpresas, listarPapelera } from '@/modulos/empresas/servicio'
import { contextoUsuario } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { CrearEjemplo } from './ejemplo'
import { Recuperar } from './recuperar'

export const metadata = { title: t('empresas.titulo') }

export default async function Empresas() {
  const c = await contextoUsuario()
  const [empresas, papelera] = await Promise.all([listarEmpresas(c), listarPapelera(c)])
  const ejemplos = (['sociedad', 'autonomo'] as const).filter((x) => !empresas.some((e) => e.esEjemplo && (e.tipo === 'autonomo') === (x === 'autonomo')))
  const crear = <Link href="/empresas/nueva" className={cx(estiloBoton({ tono: 'principal' }))}><Plus size={16} aria-hidden />{t('empresas.crear')}</Link>
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={t('empresas.titulo')} texto={empresas.length ? t('empresas.texto') : undefined} ayuda={t('empresas.ayuda')}>{empresas.length > 0 && crear}</Titulo>
      {empresas.length === 0
        ? <Panel className="flex flex-col items-start gap-3 sm:p-8">
            <Building2 size={28} className="text-principal" aria-hidden />
            <h2 className="text-xl font-semibold">{t('empresas.vacio')}</h2><p className="max-w-prose text-suave">{t('empresas.vacioTexto')}</p><div className="mt-2">{crear}</div>
          </Panel>
        : <ul className="entrada grid gap-4 md:grid-cols-2">
            {empresas.map((e) => (
              <li key={e.id}>
                <Link href={`/e/${e.id}/inicio`} className="group flex h-full items-center gap-4 rounded-panel bg-panel p-6 pulsable-suave hover:bg-tinte">
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-semibold break-words">{e.nombreComercial ?? e.razonSocial}</span>
                    {e.nombreComercial && <span className="block text-suave">{e.razonSocial}</span>}
                    <span className="mt-2 flex flex-wrap items-center gap-2.5 text-suave">{e.nif ?? t('empresas.sinNif')}<Pildora tono="neutro">{t(`roles.${e.rol as Rol}`)}</Pildora></span>
                  </span>
                  <Flecha />
                </Link>
              </li>
            ))}
          </ul>}
      {ejemplos.length > 0 && (
        <Panel className="flex flex-wrap items-center gap-4"><div className="min-w-0 flex-1 basis-72"><h2 className="text-lg font-semibold">{t('ejemplo.titulo')}</h2><p className="mt-1 text-suave">{t('ejemplo.texto')}</p></div><div className="flex flex-wrap gap-3">{ejemplos.map((x) => <CrearEjemplo key={x} cual={x} />)}</div></Panel>
      )}
      {papelera.length > 0 && (
        <Panel>
          <h2 className="text-xl font-semibold">{t('empresas.papelera')}</h2><p className="mt-1 mb-3 text-suave">{t('empresas.papeleraTexto')}</p>
          <ul className="divide-y divide-linea">{papelera.map((e) => <li key={e.id} className="flex flex-wrap items-center gap-3 py-3"><span className="min-w-0 flex-1 font-medium">{e.razonSocial}</span><Recuperar id={e.id} nombre={e.razonSocial} /></li>)}</ul>
        </Panel>
      )}
    </div>
  )
}
