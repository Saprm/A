'use client'
import { FlaskConical } from 'lucide-react'
import { useTransition } from 'react'
import { Girando } from '@/componentes/movimiento'
import { Boton } from '@/componentes/ui'
import { t } from '@/textos'
import { crearDeEjemplo } from './acciones'

export function CrearEjemplo() {
  const [pendiente, empezar] = useTransition()
  return <Boton disabled={pendiente} onClick={() => empezar(() => crearDeEjemplo())}>{pendiente ? <Girando size={16} /> : <FlaskConical size={16} aria-hidden />}{t(pendiente ? 'ejemplo.creando' : 'ejemplo.crear')}</Boton>
}
