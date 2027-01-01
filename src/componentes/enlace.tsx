import LinkNext from 'next/link'
import type { ComponentProps } from 'react'

/**
 * Enlace a otra pantalla. No la prepara por adelantado: con diez enlaces a la vista, un servidor pequeño se atasca
 * y lo que se ha pulsado tiene que esperar. Que se note el toque es cosa de `Abriendo`.
 */
export default function Link(p: ComponentProps<typeof LinkNext>) {
  return <LinkNext prefetch={false} {...p} />
}
