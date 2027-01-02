'use client'
import { useState, useTransition, type ReactNode } from 'react'
import { t } from '@/textos'
import { Dialogo } from './dialogo'
import type { Resultado } from './formulario'
import { Girando } from './movimiento'
import { Aviso, Boton } from './ui'

type Props = { boton: string; etiqueta?: string; titulo: string; texto: string; confirmar: string; accion: () => Promise<Resultado>; /** Solo el dibujo, para no repetir un botón grande en cada fila de una lista. Necesita `etiqueta`. */ icono?: ReactNode; /** Otro aspecto para el botón que abre la pregunta. */ disparador?: ReactNode; /** Más que contar antes de decidir. */ children?: ReactNode; /** Lo que se confirma no quita ni deshace nada. */ tranquilo?: boolean; alTerminar?: (r: Resultado) => void }

/** Pregunta antes de una acción importante, diciendo qué pasará. */
export function Confirmar({ boton, etiqueta, titulo, texto, confirmar, accion, icono, disparador, children, tranquilo, alTerminar }: Props) {
  const [abierto, setAbierto] = useState(false)
  const [error, setError] = useState('')
  const [pendiente, empezar] = useTransition()
  const hacer = () => empezar(async () => {
    setError('')
    try {
      const r = await accion()
      if (r.mensaje && !r.ok) return setError(r.mensaje)
      setAbierto(false)
      alTerminar?.(r)
    } catch (e) {
      if (String((e as { digest?: unknown })?.digest).startsWith('NEXT_')) throw e
      setError(t('comun.errorInesperado'))
    }
  })
  return (
    <Dialogo titulo={titulo} descripcion={texto} abierto={abierto} alCambiar={(a) => { setAbierto(a); setError('') }} disparador={disparador ?? (icono ? <button type="button" aria-label={etiqueta} title={boton} className="grid size-10 shrink-0 pulsable place-items-center rounded-full text-suave hover:bg-error-fondo hover:text-error">{icono}</button> : <Boton tono="peligro" aria-label={etiqueta}>{boton}</Boton>)}>
      {children}
      {error && <Aviso tono="error" className="mb-4">{error}</Aviso>}
      <div className="flex flex-wrap justify-end gap-3">
        <Boton onClick={() => setAbierto(false)}>{t('comun.cancelar')}</Boton>
        <Boton tono={tranquilo ? 'principal' : 'peligro'} disabled={pendiente} onClick={hacer}>{pendiente && <Girando />}{confirmar}</Boton>
      </div>
    </Dialogo>
  )
}
