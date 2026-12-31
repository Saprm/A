'use client'
import { TIPOS_EMPRESA } from '@/modulos/empresas/tipos'
import { t } from '@/textos'
import type { Resultado } from './formulario'
import { Campo } from './ui'

export function CamposEmpresa({ r, inicial = {} }: { r: Resultado; inicial?: Record<string, string> }) {
  const e = r.errores ?? {}
  const v = r.valores ?? inicial
  const campo = (nombre: string) => ({ nombre, defaultValue: v[nombre], error: e[nombre] })
  const grupo = 'grid gap-5 sm:grid-cols-6'
  const leyenda = 'mb-4 text-lg font-semibold'
  return (
    <>
      <fieldset><legend className={leyenda}>{t('empresa.identidad')}</legend>
        <div className={grupo}>
          <Campo {...campo('tipo')} etiqueta={t('empresa.tipo')} className="sm:col-span-3">{TIPOS_EMPRESA.map((x) => <option key={x} value={x}>{t(`tipos.${x}`)}</option>)}</Campo>
          <div className="sm:col-span-3">
            <Campo {...campo('nif')} etiqueta={t('empresa.nif')} opcional ayuda={t('empresa.nifAyuda')} autoComplete="off" />
            {v.nifDudoso && <label className="mt-2 flex min-h-10 items-center gap-2.5"><input type="checkbox" name="nifConfirmado" value={v.nifDudoso} className="size-5 accent-principal" />{t('nif.confirmar')}</label>}
          </div>
          <Campo {...campo('razonSocial')} etiqueta={t('empresa.razonSocial')} ayuda={t('empresa.razonSocialAyuda')} autoComplete="organization" required className="sm:col-span-3" />
          <Campo {...campo('nombreComercial')} etiqueta={t('empresa.nombreComercial')} opcional className="sm:col-span-3" />
        </div>
      </fieldset>
      <fieldset><legend className={leyenda}>{t('empresa.domicilio')}</legend>
        <div className={grupo}>
          <Campo {...campo('direccion')} etiqueta={t('empresa.direccion')} opcional autoComplete="street-address" className="sm:col-span-6" />
          <Campo {...campo('codigoPostal')} etiqueta={t('empresa.codigoPostal')} opcional inputMode="numeric" autoComplete="postal-code" className="sm:col-span-2" />
          <Campo {...campo('municipio')} etiqueta={t('empresa.municipio')} opcional autoComplete="address-level2" className="sm:col-span-2" />
          <Campo {...campo('provincia')} etiqueta={t('empresa.provincia')} opcional autoComplete="address-level1" className="sm:col-span-2" />
        </div>
      </fieldset>
      <fieldset><legend className={leyenda}>{t('empresa.contacto')}</legend>
        <div className={grupo}>
          <Campo {...campo('email')} etiqueta={t('empresa.email')} opcional type="email" className="sm:col-span-3" />
          <Campo {...campo('telefono')} etiqueta={t('empresa.telefono')} opcional type="tel" className="sm:col-span-3" />
        </div>
      </fieldset>
    </>
  )
}
