'use client'
import { useState, type FormEvent } from 'react'

/** Lo que se va escribiendo en un formulario, para enseñar el cálculo al momento y no perderlo si un campo desaparece. */
export function useValores(inicial: Record<string, string>) {
  const [v, setV] = useState(inicial)
  const alCambiar = (e: FormEvent<HTMLElement>) => {
    const x = e.target as HTMLInputElement
    if (x.name) setV((a) => ({ ...a, [x.name]: x.type === 'checkbox' ? (x.checked ? 'on' : '') : x.value }))
  }
  return { v, setV, alCambiar }
}
