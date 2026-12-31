'use client'
import { useState } from 'react'
import type { TipoCampo } from '@/modulos/contactos/tipos'
import { PAISES } from '@/modulos/paises'
import { FORMAS_PAGO, TIPOS_CONTACTO } from '@/modulos/ventas/tipos'
import { t } from '@/textos'
import type { Resultado } from './formulario'
import { Campo, cx, estiloEntrada } from './ui'

export type CampoPropio = { id: string; nombre: string; tipo: TipoCampo }
export type OpcionImpuesto = { clave: string; nombre: string }

/** `breve` deja solo lo necesario para emitir una factura. */
export function CamposContacto({ r, inicial = {}, retenciones = [], tarifas = [], propios = [], breve }: { r: Resultado; /** Campos inventados por la empresa. */ propios?: CampoPropio[]; inicial?: Record<string, string>; retenciones?: OpcionImpuesto[]; tarifas?: { id: string; nombre: string }[]; breve?: boolean }) {
  const e = r.errores ?? {}
  const v = r.valores ?? inicial
  const [pais, setPais] = useState(v.pais || 'ES')
  const espana = pais === 'ES'
  const campo = (nombre: string) => ({ nombre, defaultValue: v[nombre], error: e[nombre] })
  const grupo = 'grid gap-4 sm:grid-cols-6'
  const leyenda = 'mb-3 text-lg font-semibold'
  const casilla = 'flex min-h-10 items-center gap-2.5'
  return (
    <>
      <fieldset><legend className={breve ? 'sr-only' : leyenda}>{t('contactos.datos')}</legend>
        <div className={grupo}>
          <Campo {...campo('razonSocial')} etiqueta={t('contactos.razonSocial')} required className="sm:col-span-3" autoComplete="off" />
          {!breve && <Campo {...campo('nombreComercial')} etiqueta={t('contactos.nombreComercial')} opcional className="sm:col-span-3" autoComplete="off" />}
          <Campo {...campo('tipo')} etiqueta={t('contactos.tipo')} className={breve ? 'sm:col-span-3' : 'sm:col-span-2'}>{TIPOS_CONTACTO.map((x) => <option key={x} value={x}>{t(`tiposContacto.${x}`)}</option>)}</Campo>
          <Campo nombre="pais" defaultValue={pais} onChange={(x) => setPais(x.target.value)} error={e.pais} etiqueta={t('contactos.pais')} className={breve ? 'sm:col-span-3' : 'sm:col-span-2'}><option value="ES">{PAISES.ES}</option>{Object.entries(PAISES).filter(([k]) => k !== 'ES').map(([k, n]) => <option key={k} value={k}>{n}</option>)}</Campo>
          <div className={breve ? 'sm:col-span-3' : 'sm:col-span-2'}>
            <Campo {...campo('nif')} etiqueta={t('contactos.nif')} opcional ayuda={t(espana ? 'contactos.nifAyuda' : 'contactos.nifFuera')} autoComplete="off" />
            {v.nifDudoso && <label className={cx(casilla, 'mt-2')}><input type="checkbox" name="nifConfirmado" value={v.nifDudoso} className="size-5 accent-principal" />{t(v.nifRepetido ? 'contactos.repetidoConfirmar' : 'nif.confirmar')}</label>}
          </div>
          {breve ? <input type="hidden" name="esCliente" value="on" /> : (
            <fieldset className="sm:col-span-2" aria-describedby={e.esCliente ? 'uso-error' : undefined}><legend className="mb-1.5 font-medium">{t('contactos.uso')}</legend>
              <div className="flex flex-wrap gap-x-5">{([['esCliente', 'cliente'], ['esProveedor', 'proveedor']] as const).map(([n, k]) => <label key={n} className={casilla}><input type="checkbox" name={n} defaultChecked={v[n] === 'on'} className="size-5 accent-principal" />{t(`contactos.${k}`)}</label>)}</div>
              {e.esCliente && <p id="uso-error" className="mt-1 text-sm font-medium text-error">{e.esCliente}</p>}
            </fieldset>
          )}
        </div>
      </fieldset>
      <fieldset><legend className={breve ? 'sr-only' : leyenda}>{t('contactos.domicilio')}</legend>
        <div className={grupo}>
          <Campo {...campo('direccion')} etiqueta={t('empresa.direccion')} opcional autoComplete="off" className="sm:col-span-6" />
          <Campo {...campo('codigoPostal')} etiqueta={t('empresa.codigoPostal')} opcional inputMode={espana ? 'numeric' : undefined} autoComplete="off" className="sm:col-span-2" />
          <Campo {...campo('municipio')} etiqueta={t('empresa.municipio')} opcional autoComplete="off" className="sm:col-span-2" />
          <Campo {...campo('provincia')} etiqueta={t('empresa.provincia')} opcional autoComplete="off" className="sm:col-span-2" />
        </div>
      </fieldset>
      {!breve && <>
        <fieldset><legend className={leyenda}>{t('contactos.contacto')}</legend>
          <div className={grupo}>
            <Campo {...campo('email')} etiqueta={t('empresa.email')} opcional type="email" autoComplete="off" className="sm:col-span-3" />
            <Campo {...campo('telefono')} etiqueta={t('empresa.telefono')} opcional type="tel" autoComplete="off" className="sm:col-span-3" />
          </div>
        </fieldset>
        <fieldset><legend className={leyenda}>{t('contactos.pago')}</legend>
          <div className={grupo}>
            <Campo {...campo('formaPago')} etiqueta={t('contactos.formaPago')} className="sm:col-span-2">{FORMAS_PAGO.map((x) => <option key={x} value={x}>{t(`formasPago.${x}`)}</option>)}</Campo>
            <Campo {...campo('diasVencimiento')} etiqueta={t('contactos.dias')} ayuda={t('contactos.diasAyuda')} inputMode="numeric" className="sm:col-span-2" />
            <Campo {...campo('retencion')} etiqueta={t('contactos.retencion')} className="sm:col-span-2"><option value="">{t('contactos.sinRetencion')}</option>{retenciones.map((x) => <option key={x.clave} value={x.clave}>{x.nombre}</option>)}</Campo>
            {tarifas.length > 0 && <Campo {...campo('tarifaId')} etiqueta={t('tarifas.una')} ayuda={t('tarifas.contactoAyuda')} className="sm:col-span-3"><option value="">{t('tarifas.ninguna')}</option>{tarifas.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</Campo>}
            {espana && <div className="sm:col-span-6"><label className={casilla}><input type="checkbox" name="recargo" defaultChecked={v.recargo === 'on'} aria-describedby="recargo-ayuda" aria-invalid={e.recargo ? true : undefined} className="size-5 accent-principal" />{t('contactos.recargo')}</label>
              <p id="recargo-ayuda" className="text-sm text-suave">{t('contactos.recargoAyuda')}</p>{e.recargo && <p className="mt-1 text-sm font-medium text-error">{e.recargo}</p>}</div>}
            <Campo {...campo('iban')} etiqueta={t('contactos.iban')} opcional autoComplete="off" className="sm:col-span-3" />
            <Campo {...campo('etiquetas')} etiqueta={t('contactos.etiquetas')} opcional ayuda={t('contactos.etiquetasAyuda')} autoComplete="off" className="sm:col-span-3" />
            <div className="sm:col-span-6"><label htmlFor="notas" className="mb-1.5 block font-medium">{t('contactos.notas')}<span className="font-normal text-suave"> ({t('comun.opcional')})</span></label>
              <textarea id="notas" name="notas" rows={3} defaultValue={v.notas} className={estiloEntrada} />{e.notas && <p className="mt-1.5 text-sm font-medium text-error">{e.notas}</p>}</div>
          </div>
        </fieldset>
        {propios.length > 0 && <fieldset><legend className={leyenda}>{t('ficha.propios')}</legend>
          <div className={grupo}>{propios.map((x) => <Campo key={x.id} {...campo(`campo_${x.id}`)} etiqueta={x.nombre} opcional type={x.tipo === 'fecha' ? 'date' : 'text'} inputMode={x.tipo === 'numero' ? 'decimal' : undefined} autoComplete="off" className="sm:col-span-3" />)}</div>
        </fieldset>}
      </>}
    </>
  )
}
