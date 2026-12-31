'use client'
import { FileCode2 } from 'lucide-react'
import { useState, useTransition } from 'react'
import { Girando } from '@/componentes/movimiento'
import { Aviso, Boton, Panel } from '@/componentes/ui'
import { t } from '@/textos'

/** Pide el archivo, que el servidor comprueba antes de darlo, y lo guarda en el ordenador. */
export function Electronica({ url, codigo }: { url: string; codigo: string }) {
  const [r, setR] = useState<{ bien?: true; fallos?: string[]; mensaje?: string }>({})
  const [pendiente, empezar] = useTransition()
  const descargar = () => empezar(async () => {
    try {
      const x = await fetch(url)
      if (x.status === 422) return setR({ fallos: (await x.json() as { fallos: string[] }).fallos })
      if (!x.ok) throw new Error(String(x.status))
      const enlace = Object.assign(document.createElement('a'), { href: URL.createObjectURL(await x.blob()), download: `${codigo}.xml` })
      enlace.click()
      setTimeout(() => URL.revokeObjectURL(enlace.href), 10_000)
      setR({ bien: true })
    } catch {
      setR({ mensaje: t('errores.conexion') })
    }
  })
  return (
    <Panel>
      <h2 className="mb-1 text-lg font-semibold">{t('electronica.titulo')}</h2><p className="text-sm text-suave">{t('electronica.texto')}</p>
      <Boton className="mt-3" disabled={pendiente} onClick={descargar}>{pendiente ? <Girando /> : <FileCode2 size={16} aria-hidden />}{t(pendiente ? 'electronica.preparando' : 'electronica.descargar')}</Boton>
      {r.bien && <Aviso tono="correcto" className="mt-3">{t('electronica.correcta')}</Aviso>}
      {(r.mensaje || r.fallos) && <Aviso tono="error" className="mt-3">{r.mensaje ?? <>{t('electronica.fallo')}{r.fallos!.map((f) => <span key={f} className="mt-1 block text-sm break-words">{f}</span>)}</>}</Aviso>}
    </Panel>
  )
}
