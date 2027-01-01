'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition, type ReactNode } from 'react'
import { anotar, leerPendiente, useTareas } from '@/componentes/escaner/cola'
import { Girando } from '@/componentes/movimiento'
import { Aviso, Boton, Panel } from '@/componentes/ui'
import type { TipoArchivo } from '@/modulos/escaner/tipos'
import { t } from '@/textos'

/** Un documento subido que aún no se ha leído: se lee al abrirlo. Al terminar, la página vuelve con los datos puestos. */
export function Leyendo({ empresaId, id, nombre, tipo, children }: { empresaId: string; id: string; nombre: string; tipo: TipoArchivo; /** El documento. */ children: ReactNode }) {
  const router = useRouter(), tarea = useTareas().find((x) => x.gastoId === id), [mal, setMal] = useState(false), [pendiente, empezar] = useTransition()
  const estado = tarea?.estado
  useEffect(() => { leerPendiente(empresaId, id, nombre, tipo) }, [empresaId, id, nombre, tipo])
  useEffect(() => { if (estado === 'hecho') router.refresh() }, [estado, router])
  const aMano = () => empezar(async () => {
    setMal(false)
    try { await anotar(empresaId, id, { modo: 'imagen', lineas: [] }); router.refresh() } catch { setMal(true) }
  })
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div className="min-w-0">{children}</div>
      <Panel className="flex flex-col items-start gap-4">
        {estado === 'error' ? <Aviso tono="error">{tarea!.mensaje}</Aviso> : <p role="status" className="flex items-center gap-2.5 font-medium text-principal"><Girando />{t('escaner.leyendoEste')}</p>}
        {estado !== 'error' && <span className="block h-1.5 w-full overflow-hidden rounded-full bg-tinte"><span className="block h-full rounded-full bg-principal transition-[width] duration-300" style={{ width: `${Math.max(4, tarea?.pct ?? 0)}%` }} /></span>}
        {mal && <Aviso tono="error">{t('escaner.fallo')}</Aviso>}
        <div className="flex flex-wrap gap-2.5">{estado === 'error' && <Boton tono="principal" onClick={() => leerPendiente(empresaId, id, nombre, tipo)}>{t('escaner.reintentar')}</Boton>}<Boton disabled={pendiente} onClick={aMano}>{t('escaner.aMano')}</Boton></div>
      </Panel>
    </div>
  )
}
