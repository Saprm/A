import { Mail, MessageCircle } from 'lucide-react'
import { Panel } from '@/componentes/ui'
import { entorno } from '@/config/entorno'
import type { Contexto } from '@/db/conexion'
import { obtenerCorreo } from '@/modulos/correo/servicio'
import { hoy } from '@/modulos/dinero/fechas'
import { mensajesFactura, mensajesPrevio } from '@/modulos/envios/mensajes'
import { destinatarios, enviosDe, type Cual } from '@/modulos/envios/servicio'
import type { Previo } from '@/modulos/previos/servicio'
import type { Factura } from '@/modulos/ventas/servicio'
import { fechaHora, t } from '@/textos'
import { Enviar } from './enviar'

type Hecho = Awaited<ReturnType<typeof enviosDe>>[number]

/** Botón de enviar con todo lo que necesita saber, y lo que ya se ha enviado. */
export async function prepararEnvio(c: Contexto, d: { de: 'factura'; doc: Factura } | { de: 'previo'; doc: Previo }, ruta: string, administra: boolean, recordando?: boolean) {
  const cual: Cual = { de: d.de, id: d.doc.id }
  const [hechos, correo, quien] = await Promise.all([enviosDe(c, cual), obtenerCorreo(c), destinatarios(c, d.doc.contactoId)])
  const mensajes = d.de === 'factura' ? mensajesFactura(d.doc, hoy(), hechos) : mensajesPrevio(d.doc)
  return { hechos, boton: <Enviar empresaId={c.empresaId} cual={cual} codigo={d.doc.codigo!} pdf={`${ruta}/pdf`} mensajes={mensajes} {...quien} correo={correo?.direccion ?? null} administra={administra} demostracion={entorno.demostracion} recordando={recordando} /> }
}

export function ListaEnvios({ hechos }: { hechos: Hecho[] }) {
  if (!hechos.length) return null
  return (
    <Panel>
      <h2 className="mb-1 text-lg font-semibold">{t('envios.hechos')}</h2>
      <ul className="divide-y divide-linea">{hechos.map((x) => { const I = x.canal === 'email' ? Mail : MessageCircle; return (
        <li key={x.id} className="flex items-start gap-3 py-2.5"><I size={16} className="mt-1 shrink-0 text-suave" aria-hidden /><span className="min-w-0"><span className="block font-medium break-words">{t(`envios.por_${x.canal}`, { para: x.para })}</span><span className="text-sm text-suave">{x.clase === 'recordatorio' && `${t('envios.recordatorio')}. `}{t('envios.quien', { fecha: fechaHora(x.creadoEn), nombre: x.usuarioNombre ?? '' })}</span></span></li>
      ) })}</ul>
    </Panel>
  )
}
