'use client'
import { ExternalLink, Send } from 'lucide-react'
import { useState, useTransition } from 'react'
import { Confirmar } from '@/componentes/confirmar'
import { Formulario, type Resultado } from '@/componentes/formulario'
import { Girando } from '@/componentes/movimiento'
import { Aviso, Boton, Campo } from '@/componentes/ui'
import { t } from '@/textos'
import { guardar, probar, quitar } from './acciones'

export function FormularioCorreo({ empresaId, hay, inicial }: { empresaId: string; hay: boolean; inicial: Record<string, string> }) {
  return <Formulario accion={guardar.bind(null, empresaId)} boton={t('correo.guardar')} enviando={t('correo.comprobando')}>{(r) => <Campos r={r} v={r.valores ?? inicial} hay={hay} />}</Formulario>
}

function Campos({ r, v, hay }: { r: Resultado; v: Record<string, string>; hay: boolean }) {
  const [proveedor, setProveedor] = useState(v.proveedor)
  const gmail = proveedor === 'gmail'
  const campo = (nombre: string) => ({ nombre, defaultValue: v[nombre], error: r.errores?.[nombre], autoComplete: 'off' })
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Campo {...campo('proveedor')} etiqueta={t('correo.proveedor')} onChange={(x) => setProveedor(x.target.value)}><option value="gmail">{t('correo.gmail')}</option><option value="otro">{t('correo.otro')}</option></Campo>
      <Campo {...campo('nombre')} etiqueta={t('correo.nombre')} required />
      <Campo {...campo('direccion')} etiqueta={t('correo.direccion')} type="email" required />
      <div><Campo {...campo('claveCorreo')} etiqueta={t(gmail ? 'correo.claveGmail' : 'correo.clave')} type="password" autoComplete="new-password" ayuda={[hay && t('correo.claveGuardada'), t(gmail ? 'correo.claveGmailAyuda' : 'correo.claveAyuda')].filter(Boolean).join(' ')} />
        {gmail && <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer" className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-semibold text-principal underline">{t('correo.crearClave')}<ExternalLink size={14} aria-hidden /></a>}</div>
      {!gmail && <div className="grid animate-aparecer gap-4 sm:col-span-2 sm:grid-cols-4">
        <Campo {...campo('servidor')} etiqueta={t('correo.servidor')} ayuda={t('correo.servidorAyuda')} autoCapitalize="none" className="sm:col-span-2" />
        <Campo {...campo('puerto')} etiqueta={t('correo.puerto')}><option value="465">465</option><option value="587">587</option></Campo>
        <Campo {...campo('usuario')} etiqueta={t('correo.usuario')} ayuda={t('correo.usuarioAyuda')} autoCapitalize="none" opcional className="sm:col-span-4" />
      </div>}
    </div>
  )
}

export function OpcionesCorreo({ empresaId }: { empresaId: string }) {
  const [pendiente, empezar] = useTransition()
  const [r, setR] = useState<Resultado>({})
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <Boton disabled={pendiente} onClick={() => { setR({}); empezar(async () => setR(await probar(empresaId))) }}>{pendiente ? <Girando /> : <Send size={16} aria-hidden />}{t(pendiente ? 'envios.enviando' : 'correo.probar')}</Boton>
      <Confirmar boton={t('correo.quitar')} titulo={t('correo.quitarTitulo')} texto={t('correo.quitarTexto')} confirmar={t('correo.quitar')} accion={() => quitar(empresaId)} />
      {r.mensaje && <Aviso tono={r.ok ? 'correcto' : 'error'} className="basis-full">{r.mensaje}</Aviso>}
    </div>
  )
}
