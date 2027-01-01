'use client'
import { Camera, CircleAlert, Clock, FileUp, ScanLine, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { anadir, leerPendiente, quitar, reintentar, useTareas, useTerminadas } from '@/componentes/escaner/cola'
import { Girando } from '@/componentes/movimiento'
import { Aviso, Boton, cx, estiloBoton, Panel } from '@/componentes/ui'
import type { TipoArchivo } from '@/modulos/escaner/tipos'
import { t } from '@/textos'

const MUCHOS = 30
// Con esta lista, el iPhone convierte él mismo sus fotos a JPG
const ADMITE = 'image/jpeg,image/png,image/webp,application/pdf,text/xml,application/xml,.xml'

export function Subir({ empresaId, pendientes }: { empresaId: string; /** Se subieron y nadie los ha leído. */ pendientes: { id: string; nombre: string; tipo: TipoArchivo }[] }) {
  const router = useRouter(), tareas = useTareas().filter((x) => x.empresaId === empresaId && x.estado !== 'hecho'), terminadas = useTerminadas()
  const [encima, setEncima] = useState(false), [aviso, setAviso] = useState(''), caja = useRef<HTMLDivElement>(null), vistas = useRef(0)
  const sueltos = pendientes.filter((p) => !tareas.some((x) => x.gastoId === p.id))

  // Cada documento leído aparece abajo, en la lista, sin recargar
  useEffect(() => { if (terminadas !== vistas.current) { vistas.current = terminadas; router.refresh() } }, [terminadas, router])

  const coger = useCallback((lista: FileList | null) => {
    const suyos = [...(lista ?? [])]
    if (!suyos.length) return
    setAviso(suyos.length > MUCHOS ? t('escaner.muchos') : '')
    anadir(empresaId, suyos.slice(0, MUCHOS))
  }, [empresaId])
  useEffect(() => {
    // Lo elegido antes de que la página termine de cargar también cuenta
    for (const i of caja.current!.querySelectorAll('input')) { if (i.files?.length) coger(i.files); i.value = '' }
    // Se puede soltar en cualquier parte de la pantalla
    let salir: ReturnType<typeof setTimeout>
    const sobre = (e: DragEvent) => { if (!e.dataTransfer?.types.includes('Files')) return; e.preventDefault(); setEncima(true); clearTimeout(salir); salir = setTimeout(() => setEncima(false), 200) }
    const soltar = (e: DragEvent) => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); setEncima(false); coger(e.dataTransfer.files) }
    addEventListener('dragover', sobre)
    addEventListener('drop', soltar)
    return () => { clearTimeout(salir); removeEventListener('dragover', sobre); removeEventListener('drop', soltar) }
  }, [coger])
  const elegido = (e: ChangeEvent<HTMLInputElement>) => { coger(e.target.files); e.target.value = '' }
  const boton = (principal: boolean) => cx(estiloBoton({ tono: principal ? 'principal' : 'normal' }), 'cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-principal')

  return (
    <>
      <div ref={caja} className={cx('flex flex-col items-center gap-3 rounded-panel border-2 border-dashed border-control bg-panel px-5 py-7 text-center transition-[background-color,border-color,scale] duration-200', encima && 'scale-[1.01] border-principal bg-tinte')}>
        <span className={cx('grid size-12 place-items-center rounded-full bg-tinte text-principal transition-transform duration-200', encima && '-translate-y-1')}><ScanLine size={22} aria-hidden /></span>
        <div><p className="text-lg font-semibold pointer-coarse:hidden">{t('escaner.soltar')}</p><p className="text-sm text-suave">{t('escaner.soltarTexto')}</p></div>
        <div className="flex flex-wrap justify-center gap-2.5">
          <label className={cx(boton(true), 'hidden pointer-coarse:inline-flex')}><Camera size={17} aria-hidden />{t('escaner.foto')}<input type="file" accept="image/*" capture="environment" className="sr-only" onChange={elegido} /></label>
          <label className={cx(boton(true), 'pointer-coarse:hidden')}><FileUp size={17} aria-hidden />{t('escaner.elegir')}<input type="file" multiple accept={ADMITE} className="sr-only" onChange={elegido} /></label>
          <label className={cx(boton(false), 'hidden pointer-coarse:inline-flex')}><FileUp size={17} aria-hidden />{t('escaner.elegirFotos')}<input type="file" multiple accept={ADMITE} className="sr-only" onChange={elegido} /></label>
        </div>
      </div>
      {aviso && <Aviso tono="aviso">{aviso}</Aviso>}
      {sueltos.length > 0 && <div className="flex flex-wrap items-center gap-3 rounded-xl bg-aviso-fondo p-4"><p className="min-w-0 flex-1 font-medium text-aviso">{t('escaner.sueltos', { n: sueltos.length })}</p><Boton onClick={() => sueltos.forEach((p) => leerPendiente(empresaId, p.id, p.nombre, p.tipo))}>{t('escaner.leerAhora')}</Boton></div>}
      {tareas.length > 0 && <Panel aria-labelledby="titulo-curso" className="animate-aparecer">
        <h2 id="titulo-curso" className="text-lg font-semibold">{t('escaner.enCurso')}</h2>
        {tareas.some((x) => x.estado !== 'error') && <p className="mt-1 text-sm text-suave">{t('escaner.cerrar')}</p>}
        <ul className="mt-2 divide-y divide-linea">{tareas.map((x) => (
          <li key={x.clave} className="flex min-h-12 flex-wrap items-center gap-3 py-2.5">
            {x.estado === 'error' ? <CircleAlert size={18} className="shrink-0 text-error" aria-hidden /> : x.estado === 'espera' ? <Clock size={18} className="shrink-0 text-suave" aria-hidden /> : <span className="text-principal"><Girando /></span>}
            <span className="min-w-0 flex-1 basis-40"><span className="block font-medium break-words">{x.nombre}</span>
              <span className={cx('block text-sm', x.estado === 'error' ? 'font-medium text-error' : 'text-suave')}>{x.estado === 'error' ? x.mensaje : x.estado === 'espera' ? t('escaner.esperando') : x.estado === 'subiendo' ? t('escaner.subiendo') : t('escaner.leyendoPct', { pct: x.pct })}</span>
              {x.estado === 'leyendo' && <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-tinte"><span className="block h-full rounded-full bg-principal transition-[width] duration-300" style={{ width: `${Math.max(4, x.pct)}%` }} /></span>}</span>
            {x.estado === 'error' && <><Boton onClick={() => reintentar(x.clave)}>{t('escaner.reintentar')}</Boton><button type="button" aria-label={t('escaner.quitar', { nombre: x.nombre })} onClick={() => quitar(x.clave)} className="grid size-10 pulsable place-items-center rounded-full text-suave hover:bg-tinte"><X size={17} aria-hidden /></button></>}
          </li>
        ))}</ul>
      </Panel>}
    </>
  )
}
