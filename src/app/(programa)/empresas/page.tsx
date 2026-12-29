import { Building2, ChevronRight, Plus } from 'lucide-react'
import Link from 'next/link'
import { Titulo } from '@/componentes/pagina'
import { cx, estiloBoton, Panel, Pildora } from '@/componentes/ui'
import type { Rol } from '@/db/esquema'
import { listarEmpresas, listarPapelera } from '@/modulos/empresas/servicio'
import { contextoUsuario } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { Recuperar } from './recuperar'

export const metadata = { title: t('empresas.titulo') }

export default async function Empresas() {
  const c = await contextoUsuario()
  const [empresas, papelera] = await Promise.all([listarEmpresas(c), listarPapelera(c)])
  const crear = <Link href="/empresas/nueva" className={cx(estiloBoton({ tono: 'principal' }))}><Plus size={18} aria-hidden />{t('empresas.crear')}</Link>
  return (
    <div className="flex flex-col gap-6">
      <Titulo titulo={t('empresas.titulo')} texto={empresas.length ? t('empresas.texto') : undefined} ayuda={t('empresas.ayuda')}>{empresas.length > 0 && crear}</Titulo>
      {empresas.length === 0
        ? <Panel className="flex flex-col items-start gap-3 sm:p-10">
            <Building2 size={36} className="text-principal" aria-hidden />
            <h2 className="text-xl font-semibold">{t('empresas.vacio')}</h2><p className="max-w-prose text-suave">{t('empresas.vacioTexto')}</p><div className="mt-2">{crear}</div>
          </Panel>
        : <ul className="grid gap-4 md:grid-cols-2">
            {empresas.map((e) => (
              <li key={e.id}>
                <Link href={`/e/${e.id}/inicio`} className="flex h-full items-center gap-4 rounded-panel bg-panel p-6 transition-colors duration-150 hover:bg-tinte">
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-semibold break-words">{e.nombreComercial ?? e.razonSocial}</span>
                    {e.nombreComercial && <span className="block text-suave">{e.razonSocial}</span>}
                    <span className="mt-2 flex flex-wrap items-center gap-2.5 text-suave">{e.nif ?? t('empresas.sinNif')}<Pildora tono="neutro">{t(`roles.${e.rol as Rol}`)}</Pildora></span>
                  </span>
                  <ChevronRight className="shrink-0 text-suave" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>}
      {papelera.length > 0 && (
        <Panel>
          <h2 className="text-xl font-semibold">{t('empresas.papelera')}</h2><p className="mt-1 mb-3 text-suave">{t('empresas.papeleraTexto')}</p>
          <ul className="divide-y divide-linea">{papelera.map((e) => <li key={e.id} className="flex flex-wrap items-center gap-3 py-3"><span className="min-w-0 flex-1 font-medium">{e.razonSocial}</span><Recuperar id={e.id} nombre={e.razonSocial} /></li>)}</ul>
        </Panel>
      )}
    </div>
  )
}
