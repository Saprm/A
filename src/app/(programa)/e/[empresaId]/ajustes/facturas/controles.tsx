'use client'
import { ImagePlus, Plus, ShieldCheck, X } from 'lucide-react'
import { useState, useTransition } from 'react'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario, type Resultado } from '@/componentes/formulario'
import { Girando } from '@/componentes/movimiento'
import { Aviso, Boton, Campo, cx, estiloBoton, estiloEntrada } from '@/componentes/ui'
import { CLASES_FACTURA } from '@/modulos/ventas/tipos'
import { COLORES } from '@/modulos/ventas/colores'
import { t } from '@/textos'
import { anadirSerie, comprobar, guardarAspecto, tocarSerie } from './acciones'

/** Reduce la foto en el propio navegador: sale nítida en la factura y no pesa. */
async function reducir(archivo: File): Promise<string> {
  const imagen = await createImageBitmap(archivo)
  const escala = Math.min(1, 600 / imagen.width, 240 / imagen.height)
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.max(1, Math.round(imagen.width * escala))
  lienzo.height = Math.max(1, Math.round(imagen.height * escala))
  lienzo.getContext('2d')!.drawImage(imagen, 0, 0, lienzo.width, lienzo.height)
  const png = lienzo.toDataURL('image/png')
  if (png.length < 350_000) return png
  // Una foto pesa demasiado en PNG. En JPG el fondo transparente saldría negro: se pone blanco
  const c = lienzo.getContext('2d')!
  c.globalCompositeOperation = 'destination-over'; c.fillStyle = '#fff'; c.fillRect(0, 0, lienzo.width, lienzo.height)
  return lienzo.toDataURL('image/jpeg', 0.85)
}

export function Aspecto({ empresaId, inicial, logo: guardado }: { empresaId: string; inicial: Record<string, string>; logo: string | null }) {
  const [logo, setLogo] = useState(guardado)
  const [tocado, setTocado] = useState(false)
  const [error, setError] = useState('')
  const elegir = async (f?: File) => {
    if (!f) return
    try { setLogo(await reducir(f)); setTocado(true); setError('') } catch { setError(t('errores.logo')) }
  }
  return (
    <Formulario accion={guardarAspecto.bind(null, empresaId)} boton={t('comun.guardar')} alTerminar={() => setTocado(false)}>
      {(r) => {
        const v = r.valores ?? inicial
        return <>
          <div><p className="mb-1.5 font-medium">{t('ajustesFacturas.logo')}</p>
            <div className="flex flex-wrap items-center gap-3">
              {/* El fondo es siempre blanco, como el papel de la factura */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <span className="grid h-16 min-w-32 place-items-center rounded-xl border border-linea bg-white px-3 text-sm text-[#56635f]">{logo ? <img src={logo} alt={t('ajustesFacturas.logo')} className="max-h-12 max-w-40" /> : t('ajustesFacturas.sinLogo')}</span>
              <label className={cx(estiloBoton(), 'cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-principal')}><ImagePlus size={16} aria-hidden />{t('ajustesFacturas.elegirLogo')}<input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => { elegir(e.target.files?.[0]); e.target.value = '' }} /></label>
              {logo && <Boton onClick={() => { setLogo(null); setTocado(true) }}><X size={16} aria-hidden />{t('ajustesFacturas.quitarLogo')}</Boton>}
            </div>
            <input type="hidden" name="logo" value={tocado ? logo ?? '' : 'igual'} />
            <p className="mt-1.5 text-sm text-suave">{t('ajustesFacturas.logoAyuda')}</p>{(error || r.errores?.logo) && <p className="text-sm font-medium text-error">{error || r.errores?.logo}</p>}
          </div>
          <fieldset><legend className="mb-1.5 font-medium">{t('ajustesFacturas.color')}</legend>
            <div className="flex flex-wrap gap-2.5">{COLORES.map((c) => (
              <label key={c.clave} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-linea px-3 pulsable has-checked:border-principal has-checked:bg-tinte has-focus-visible:outline-3 has-focus-visible:outline-principal">
                <input type="radio" name="colorFactura" value={c.valor} defaultChecked={v.colorFactura === c.valor} className="sr-only" /><span className="size-4 rounded-full" style={{ background: c.valor }} aria-hidden />{t(`ajustesFacturas.colores.${c.clave}`)}
              </label>
            ))}</div></fieldset>
          <Campo nombre="tiqueAmplio" etiqueta={t('ajustesFacturas.tique')} ayuda={t('ajustesFacturas.tiqueAyuda')} defaultValue={v.tiqueAmplio}><option value="no">{t('ajustesFacturas.tiqueNormal')}</option><option value="si">{t('ajustesFacturas.tiqueAmplio')}</option></Campo>
          <Campo nombre="iban" etiqueta={t('ajustesFacturas.iban')} opcional ayuda={t('ajustesFacturas.ibanAyuda')} autoComplete="off" defaultValue={v.iban} error={r.errores?.iban} />
          <div><label htmlFor="pieFactura" className="mb-1.5 block font-medium">{t('ajustesFacturas.pie')}<span className="font-normal text-suave"> ({t('comun.opcional')})</span></label><textarea id="pieFactura" name="pieFactura" rows={2} defaultValue={v.pieFactura} aria-describedby="pie-ayuda" className={estiloEntrada} /><p id="pie-ayuda" className="mt-1.5 text-sm text-suave">{t('ajustesFacturas.pieAyuda')}</p>{r.errores?.pieFactura && <p className="text-sm font-medium text-error">{r.errores.pieFactura}</p>}</div>
        </>
      }}
    </Formulario>
  )
}

export function AnadirSerie({ empresaId, anio }: { empresaId: string; anio: string }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <Dialogo titulo={t('series.nueva')} abierto={abierto} alCambiar={setAbierto} disparador={<Boton><Plus size={16} aria-hidden />{t('series.nueva')}</Boton>}>
      <Formulario accion={anadirSerie.bind(null, empresaId)} boton={t('series.guardar')} alTerminar={() => setAbierto(false)}>
        {(r) => <>
          <Campo nombre="clase" etiqueta={t('series.clase')} defaultValue={r.valores?.clase}>{CLASES_FACTURA.map((c) => <option key={c} value={c}>{t(`clasesSerie.${c}`)}</option>)}</Campo>
          <Campo nombre="nombre" etiqueta={t('series.nombre')} autoComplete="off" defaultValue={r.valores?.nombre} error={r.errores?.nombre} />
          <Campo nombre="prefijo" etiqueta={t('series.prefijo')} ayuda={t('series.prefijoAyuda', { anio })} maxLength={5} autoComplete="off" defaultValue={r.valores?.prefijo} error={r.errores?.prefijo} />
        </>}
      </Formulario>
    </Dialogo>
  )
}

export function AccionesSerie({ empresaId, id, nombre, activa }: { empresaId: string; id: string; nombre: string; activa: boolean }) {
  const [pendiente, empezar] = useTransition()
  const [error, setError] = useState('')
  const hacer = (c: 'habitual' | 'activar' | 'desactivar') => empezar(async () => { const r = await tocarSerie(empresaId, id, c); setError(r.mensaje ?? '') })
  return <>
    <Boton disabled={pendiente} aria-label={`${t('series.usar')}: ${nombre}`} onClick={() => hacer('habitual')}>{t('series.usar')}</Boton>
    <Boton disabled={pendiente} aria-label={`${t(activa ? 'series.desactivar' : 'series.activar')}: ${nombre}`} onClick={() => hacer(activa ? 'desactivar' : 'activar')}>{t(activa ? 'series.desactivar' : 'series.activar')}</Boton>
    {error && <Aviso tono="error" className="basis-full">{error}</Aviso>}
  </>
}

export function Comprobar({ empresaId }: { empresaId: string }) {
  const [pendiente, empezar] = useTransition()
  const [r, setR] = useState<Resultado>()
  return <>
    <Boton disabled={pendiente} onClick={() => empezar(async () => setR(await comprobar(empresaId)))}>{pendiente ? <Girando /> : <ShieldCheck size={16} aria-hidden />}{t(pendiente ? 'ajustesFacturas.comprobando' : 'ajustesFacturas.comprobar')}</Boton>
    {r?.mensaje && <Aviso tono={r.ok ? 'correcto' : 'error'} className="basis-full">{r.mensaje}</Aviso>}
  </>
}
