'use client'
import type { ComponentProps } from 'react'
import { Nuevo } from '@/componentes/nuevo'
import { Editor } from './editor'

export const EditorNuevo = ({ origen, ruta, ...p }: Omit<ComponentProps<typeof Editor>, 'id' | 'faltas' | 'alCrear'> & { origen: string; ruta: string }) => <Nuevo origen={origen} ruta={ruta} pintar={(alCrear) => <Editor {...p} id={null} faltas={[]} alCrear={alCrear} />} />
