'use client'
import { useState, type ReactNode } from 'react'
import { Boton } from './ui'

/** Una lista larga, al principio solo con lo que interesa ahora. */
export function VerMas({ filas, desde = 0, cuantas = 12, texto, columnas }: { filas: ReactNode[]; desde?: number; cuantas?: number; texto: string; /** Si son filas de una tabla. */ columnas?: number }) {
  const [todas, setTodas] = useState(false), corta = !todas && filas.length > cuantas + 2
  const boton = corta && <Boton className="min-h-9 px-4 py-1 text-sm" onClick={() => setTodas(true)}>{texto}</Boton>, ver = corta ? filas.slice(desde, desde + cuantas) : filas
  return columnas ? <tbody className="divide-y divide-linea tabular-nums">{ver}{boton && <tr><td colSpan={columnas} className="pt-3">{boton}</td></tr>}</tbody> : <>{ver}{boton && <div>{boton}</div>}</>
}
