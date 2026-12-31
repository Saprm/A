import type { ReactNode } from 'react'

/** Se vuelve a montar en cada sección, y así su contenido entra con movimiento. */
export default function Seccion({ children }: { children: ReactNode }) {
  return <div className="entrada flex flex-col gap-6">{children}</div>
}
