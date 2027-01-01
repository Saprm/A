'use client'
import { Download, FileCode2, ZoomIn, ZoomOut } from 'lucide-react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { useEffect, useRef, useState } from 'react'
import { Girando } from '@/componentes/movimiento'
import { cx, estiloBoton, Panel } from '@/componentes/ui'
import type { TipoArchivo } from '@/modulos/escaner/tipos'
import { t } from '@/textos'
import { abrirPdf, dibujar } from './leer'

const AUMENTOS = [1, 1.5, 2.25, 3.5]

/** El papel, al lado de sus datos. El PDF se dibuja aquí mismo: nunca se abre con otro programa dentro de la página. */
export function Visor({ url, tipo, nombre, demostracion }: { url: string; tipo: TipoArchivo; nombre: string; demostracion: boolean }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy>(), [mal, setMal] = useState(false), [aumento, setAumento] = useState(0)
  useEffect(() => {
    if (tipo !== 'pdf') return
    let vale = true, cerrar = () => {}
    void (async () => {
      try {
        const r = await fetch(url)
        if (!r.ok || r.redirected) throw new Error(String(r.status))
        const tarea = await abrirPdf(await r.blob())
        cerrar = () => void tarea.destroy()
        if (!vale) return cerrar()
        const p = await tarea.promise
        if (vale) setPdf(p)
      } catch { if (vale) setMal(true) }
    })()
    return () => { vale = false; cerrar() }
  }, [url, tipo])
  const boton = 'grid size-10 pulsable place-items-center rounded-full hover:bg-tinte disabled:opacity-40', ancho = `${AUMENTOS[aumento]! * 100}%`, seVe = tipo !== 'xml' && !mal
  return (
    <Panel aria-label={t('escaner.documento')} className="p-3 sm:p-3">
      <div className="flex items-center gap-1 pb-2 pl-2">
        <h2 className="min-w-0 flex-1 truncate text-sm font-medium" title={nombre}>{nombre}</h2>
        {seVe && <><button type="button" className={boton} aria-label={t('escaner.reducir')} title={t('escaner.reducir')} disabled={!aumento} onClick={() => setAumento(aumento - 1)}><ZoomOut size={17} aria-hidden /></button>
          <button type="button" className={boton} aria-label={t('escaner.ampliar')} title={t('escaner.ampliar')} disabled={aumento === AUMENTOS.length - 1} onClick={() => setAumento(aumento + 1)}><ZoomIn size={17} aria-hidden /></button></>}
        {!mal && <a href={url} download={nombre} className={boton} aria-label={t('escaner.abrir')} title={t('escaner.abrir')}><Download size={17} aria-hidden /></a>}
      </div>
      {mal ? <p className="rounded-xl bg-fondo p-5 text-suave">{t(demostracion ? 'escaner.noEstaPrueba' : 'escaner.noEsta')}</p>
        : tipo === 'xml' ? <div className="flex flex-col items-start gap-3 rounded-xl bg-fondo p-5"><FileCode2 size={26} className="text-principal" aria-hidden /><p>{t('escaner.electronica')}</p><a href={url} download={nombre} className={estiloBoton()}><Download size={16} aria-hidden />{t('escaner.abrir')}</a></div>
        : <div tabIndex={0} role="region" aria-label={t('escaner.visto')} className="relative max-h-[42vh] min-h-40 overflow-auto rounded-xl bg-fondo lg:max-h-[calc(100vh-11rem)]">
            <div className="flex flex-col gap-2 transition-[width] duration-200" style={{ width: ancho }}>
              {tipo !== 'pdf'
                // eslint-disable-next-line @next/next/no-img-element -- es un archivo privado: no puede pasar por el servicio de imágenes
                ? <img src={url} alt={t('escaner.visto')} className="block w-full" ref={(i) => { if (i?.complete && !i.naturalWidth) setMal(true) }} onError={() => setMal(true)} />
                : pdf ? Array.from({ length: pdf.numPages }, (_, i) => <Pagina key={i} pdf={pdf} n={i + 1} aumento={AUMENTOS[aumento]!} />) : <span className="grid h-40 place-items-center text-principal"><Girando /></span>}
            </div>
          </div>}
    </Panel>
  )
}

/** Cada página se dibuja al llegar a ella. */
function Pagina({ pdf, n, aumento }: { pdf: PDFDocumentProxy; n: number; aumento: number }) {
  const ref = useRef<HTMLCanvasElement>(null), [cerca, setCerca] = useState(false)
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => { if (e!.isIntersecting) setCerca(true) }, { rootMargin: '400px' })
    o.observe(ref.current!)
    return () => o.disconnect()
  }, [])
  useEffect(() => {
    if (!cerca) return
    let vale = true, parar = () => {}
    void (async () => {
      const pagina = await pdf.getPage(n), c = ref.current
      if (!vale || !c) return
      const { tarea, donde } = await dibujar(pagina, Math.min(2600, (c.parentElement!.parentElement!.clientWidth || 600) * aumento * Math.min(2, devicePixelRatio)))
      parar = () => tarea.cancel()
      if (!vale) return parar()
      await tarea.promise
      // Se dibuja aparte y se cambia de golpe, para que no parpadee
      if (!vale) return
      c.width = donde.width; c.height = donde.height
      c.getContext('2d')!.drawImage(donde, 0, 0)
      c.style.aspectRatio = `${donde.width} / ${donde.height}`
      c.dataset.lista = 'si'
      donde.width = 0
    })().catch(() => {})
    return () => { vale = false; parar() }
  }, [cerca, pdf, n, aumento])
  return <canvas ref={ref} role="img" aria-label={t('escaner.paginaDe', { n, de: pdf.numPages })} className={cx('block w-full bg-white')} style={{ aspectRatio: '210 / 297' }} />
}
