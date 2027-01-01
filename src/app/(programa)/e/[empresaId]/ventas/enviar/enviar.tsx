'use client'
import { BellRing, Download, Mail, MessageCircle, Plus, Send } from 'lucide-react'
import Link from '@/componentes/enlace'
import { useState, type ReactNode } from 'react'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario } from '@/componentes/formulario'
import { AreaTexto, Aviso, Boton, Campo, cx, estiloBoton } from '@/componentes/ui'
import type { Propuesta } from '@/modulos/envios/mensajes'
import type { Cual } from '@/modulos/envios/servicio'
import { telefonoWhatsapp } from '@/modulos/envios/telefono'
import { CANALES, type Canal, type ClaseEnvio } from '@/modulos/envios/tipos'
import { t } from '@/textos'
import { enviar, whatsappAbierto } from './acciones'

type Props = {
  empresaId: string; cual: Cual; codigo: string; pdf: string; mensajes: { documento: Propuesta; recordatorio: Propuesta | null }
  emails: { nombre: string; email: string; marcado: boolean }[]; telefonos: { nombre: string; telefono: string }[]
  /** Desde qué dirección se envía, si ya está configurado. */ correo: string | null; administra: boolean; demostracion: boolean; /** Llega desde un aviso de pago vencido. */ recordando?: boolean
}

/** Botones para mandar el documento o recordar su pago. Nada sale hasta que la persona lo envía. */
export function Enviar({ recordando, ...p }: Props) {
  const [hecho, setHecho] = useState('')
  const [abierto, setAbierto] = useState<ClaseEnvio | null>(recordando && p.mensajes.recordatorio ? 'recordatorio' : null)
  const uno = (clase: ClaseEnvio, boton: ReactNode) => (
    <Dialogo titulo={t(clase === 'documento' ? 'envios.titulo' : 'envios.recordarTitulo', { codigo: p.codigo })} descripcion={clase === 'recordatorio' ? t('envios.recordarTexto') : undefined} abierto={abierto === clase} alCambiar={(a) => { setAbierto(a ? clase : null); if (a) setHecho('') }} disparador={boton}>
      <Mensaje {...p} clase={clase} m={p.mensajes[clase]!} alEnviar={(texto) => { setAbierto(null); setHecho(texto) }} />
    </Dialogo>
  )
  return (
    <>
      {uno('documento', <Boton><Send size={16} aria-hidden />{t('envios.boton')}</Boton>)}
      {p.mensajes.recordatorio && uno('recordatorio', <Boton><BellRing size={16} aria-hidden />{t('envios.recordar')}</Boton>)}
      {hecho && <Aviso tono="correcto" className="basis-full">{hecho}</Aviso>}
    </>
  )
}

const Icono = { email: Mail, whatsapp: MessageCircle }

function Mensaje({ empresaId, cual, codigo, pdf, m, clase, emails, telefonos, correo, administra, demostracion, alEnviar }: Omit<Props, 'mensajes' | 'recordando'> & { clase: ClaseEnvio; m: Propuesta; alEnviar: (texto: string) => void }) {
  const [canal, setCanal] = useState<Canal>('email')
  const archivo = `${codigo}.pdf`
  return (
    <>
      <fieldset className="mb-4 grid grid-cols-2 gap-1 rounded-full bg-tinte p-1"><legend className="sr-only">{t('envios.porDonde')}</legend>
        {CANALES.map((x) => { const I = Icono[x]; return (
          <label key={x} className={cx('flex min-h-9 cursor-pointer items-center justify-center gap-2 rounded-full pulsable font-semibold has-focus-visible:outline-3 has-focus-visible:outline-principal', canal === x ? 'bg-panel text-principal shadow-sm' : 'text-suave hover:text-texto')}>
            <input type="radio" name="canal" value={x} checked={canal === x} onChange={() => setCanal(x)} className="sr-only" /><I size={16} aria-hidden />{t(`envios.${x}`)}
          </label>) })}
      </fieldset>
      {canal === 'whatsapp' ? <PorWhatsapp {...{ empresaId, cual, clase, m, telefonos, pdf, archivo }} /> : correo && !demostracion ? (
        <Formulario accion={enviar.bind(null, empresaId, cual)} boton={t('envios.enviar')} enviando={t('envios.enviando')} alTerminar={(r) => alEnviar(r.mensaje ?? '')}>{(r) => <CamposEmail {...{ r, clase, m, emails, archivo }} />}</Formulario>
      ) : (
        <div className="flex flex-col gap-4">
          {demostracion ? <Aviso tono="aviso">{t('correo.demostracion')}</Aviso> : <><Aviso tono="aviso">{t('envios.sinCorreo')}{!administra && ` ${t('envios.pideAdministrador')}`}</Aviso>{administra && <Link href={`/e/${empresaId}/ajustes/correo`} className={cx(estiloBoton({ tono: 'principal' }), 'self-start')}>{t('envios.configurar')}</Link>}</>}
          <div><p className="mb-1.5 text-sm text-suave">{t('envios.propuesta')}</p><div className="rounded-xl border border-linea px-4 py-3"><p className="font-semibold">{m.asunto}</p><p className="mt-2 whitespace-pre-line">{m.email}</p></div></div>
        </div>
      )}
    </>
  )
}

function CamposEmail({ r, clase, m, emails, archivo }: { r: Parameters<Parameters<typeof Formulario>[0]['children']>[0]; clase: ClaseEnvio; m: Propuesta; emails: Props['emails']; archivo: string }) {
  const e = r.errores ?? {}, v = r.valores ?? { asunto: m.asunto, texto: m.email, copia: 'on', para: emails.filter((x) => x.marcado).map((x) => x.email).join(', ') }
  const [para, setPara] = useState(v.para ?? '')
  const faltan = emails.filter((x) => !para.toLowerCase().includes(x.email.toLowerCase()))
  return (
    <>
      <input type="hidden" name="clase" value={clase} />
      <div>
        <Campo nombre="para" etiqueta={t('envios.para')} ayuda={t('envios.paraAyuda')} error={e.para} value={para} onChange={(x) => setPara(x.target.value)} type="text" inputMode="email" autoComplete="off" autoCapitalize="none" />
        {faltan.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{faltan.map((x) => <button key={x.email + x.nombre} type="button" onClick={() => setPara([para.trim().replace(/[,;]$/, ''), x.email].filter(Boolean).join(', '))} className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border border-linea px-3 text-sm font-medium pulsable hover:bg-tinte"><Plus size={14} className="shrink-0" aria-hidden /><span className="truncate">{t('envios.anadir', { nombre: x.nombre })}</span></button>)}</div>}
      </div>
      <Campo nombre="asunto" etiqueta={t('envios.asunto')} defaultValue={v.asunto} error={e.asunto} autoComplete="off" />
      <AreaTexto nombre="texto" etiqueta={t('envios.mensaje')} defaultValue={v.texto} error={e.texto} rows={9} />
      <div className="text-sm"><p className="text-suave">{t('envios.adjunto', { archivo })}</p>
        <label className="mt-1.5 flex min-h-9 items-center gap-2.5"><input type="checkbox" name="copia" defaultChecked={v.copia === 'on'} className="size-5 accent-principal" />{t('envios.copia')}</label></div>
    </>
  )
}

function PorWhatsapp({ empresaId, cual, clase, m, telefonos, pdf, archivo }: Pick<Props, 'empresaId' | 'cual' | 'telefonos' | 'pdf'> & { clase: ClaseEnvio; m: Propuesta; archivo: string }) {
  const [telefono, setTelefono] = useState((telefonos.find((x) => telefonoWhatsapp(x.telefono)) ?? telefonos[0])?.telefono ?? '')
  const [texto, setTexto] = useState(m.whatsapp)
  const numero = telefonoWhatsapp(telefono), listo = numero && texto.trim()
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Campo nombre="telefono" etiqueta={t('envios.telefono')} value={telefono} onChange={(x) => setTelefono(x.target.value)} type="tel" autoComplete="off" error={telefono.trim() && !numero ? t('envios.telefonoMal') : undefined} ayuda={telefono.trim() ? undefined : t('envios.telefonoMal')} />
        {telefonos.length > 1 && <div className="mt-2 flex flex-wrap gap-2">{telefonos.filter((x) => x.telefono !== telefono).map((x) => <button key={x.nombre + x.telefono} type="button" onClick={() => setTelefono(x.telefono)} className="inline-flex min-h-8 max-w-full items-center rounded-full border border-linea px-3 text-sm font-medium pulsable hover:bg-tinte"><span className="truncate">{x.nombre}</span></button>)}</div>}
      </div>
      <AreaTexto nombre="textoWhatsapp" etiqueta={t('envios.mensaje')} value={texto} onChange={(x) => setTexto(x.target.value)} maxLength={5000} rows={8} />
      <p className="text-sm text-suave">{t('envios.sinPdf')} <a href={pdf} download className="inline-flex items-center gap-1 font-semibold text-principal underline"><Download size={14} aria-hidden />{t('envios.descargar', { archivo })}</a></p>
      {listo
        ? <a href={`https://wa.me/${numero}?text=${encodeURIComponent(texto.trim())}`} target="_blank" rel="noreferrer" onClick={() => { void whatsappAbierto(empresaId, cual, { clase, para: numero, texto: texto.trim() }) }} className={cx(estiloBoton({ tono: 'principal' }), 'self-start')}><MessageCircle size={16} aria-hidden />{t('envios.abrir')}</a>
        : <Boton tono="principal" disabled className="self-start"><MessageCircle size={16} aria-hidden />{t('envios.abrir')}</Boton>}
    </div>
  )
}
