'use client'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { alSalir } from '@/componentes/salida'
import { Editor } from './editor'

/**
 * El editor de un documento que aún no existe. Al guardarse, la dirección pasa a ser la del documento, pero para Next la página sigue siendo «nuevo».
 * Por eso hay que vaciarlo a mano al pedir otro nuevo, y abrir el documento de verdad al volver atrás.
 */
export function EditorNuevo({ origen, ruta, ...p }: Omit<ComponentProps<typeof Editor>, 'id' | 'faltas' | 'alCrear'> & { /** De qué parte: cambia si se duplica otro o se elige otro cliente. */ origen: string; /** La dirección de la página «nuevo». */ ruta: string }) {
  const router = useRouter(), aqui = usePathname(), propia = useRef('')
  const [vez, setVez] = useState(0), [suyo, setSuyo] = useState(''), [antes, setAntes] = useState(aqui)
  if (aqui !== antes) {
    setAntes(aqui)
    if (aqui === ruta) setSuyo('')
  }
  // La dirección es la de un documento que no es el que se está escribiendo: se ha vuelto atrás
  const volviendo = aqui !== ruta && aqui !== suyo
  useEffect(() => { if (volviendo) router.replace(aqui) }, [volviendo, aqui, router])
  useEffect(() => { if (aqui === ruta) propia.current = location.pathname + location.search }, [aqui, ruta, origen])
  useEffect(() => alSalir((a) => { if (a.pathname + a.search === propia.current) setVez((n) => n + 1) }), [])
  return volviendo ? null : <Editor key={`${origen}-${vez}`} {...p} id={null} faltas={[]} alCrear={setSuyo} />
}
