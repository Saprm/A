'use client'
import { usePathname } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { Esqueleto } from './esqueleto'
import { alSalir } from './salida'

/** Si algo fallara y la pantalla no llegase, se vuelve a ver la que había. */
const PACIENCIA = 15_000
/** Parte de la dirección que comparte pestañas, que se quedan a la vista. */
const seccion = (ruta: string) => ruta.match(/^\/e\/[^/]+\/(?:ventas|compras|productos|contabilidad|ajustes)(?=\/|$)/)?.[0]

/** Cambia el contenido por su silueta en cuanto se pulsa un enlace, sin esperar al servidor. Lo de antes sigue ahí, oculto, por si aún está guardando. */
export function Abriendo({ dentro = false, children }: { /** Debajo de las pestañas de una sección. */ dentro?: boolean; children: ReactNode }) {
  const aqui = usePathname()
  const [yendo, setYendo] = useState(false), [antes, setAntes] = useState(aqui)
  if (aqui !== antes) { setAntes(aqui); setYendo(false) }
  useEffect(() => {
    let espera: ReturnType<typeof setTimeout>
    const dejar = alSalir((a) => {
      const misma = !!seccion(aqui) && seccion(aqui) === seccion(a.pathname)
      if (a.pathname === aqui || misma !== dentro) return
      setYendo(true)
      clearTimeout(espera)
      espera = setTimeout(() => setYendo(false), PACIENCIA)
    })
    return () => { clearTimeout(espera); dejar() }
  }, [aqui, dentro])
  return <>{yendo && <Esqueleto />}<div hidden={yendo} className="contents">{children}</div></>
}
