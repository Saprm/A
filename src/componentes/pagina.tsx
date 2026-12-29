'use client'
import { CircleQuestionMark } from 'lucide-react'
import type { ReactNode } from 'react'
import { t } from '@/textos'
import { Dialogo } from './dialogo'
import { Boton, estiloTitulo } from './ui'

/** Título de pantalla con su botón de ayuda. Toda pantalla lleva uno. */
export function Titulo({ titulo, texto, ayuda, children }: { titulo: string; texto?: string; ayuda: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-4">
      <div className="min-w-0 flex-1 basis-72">
        <h1 className={estiloTitulo}>{titulo}</h1>
        {texto && <p className="mt-1.5 max-w-prose text-suave">{texto}</p>}
      </div>
      <div className="flex flex-wrap gap-2.5">
        <Dialogo titulo={t('comun.ayuda')} descripcion={ayuda} disparador={<Boton><CircleQuestionMark size={18} aria-hidden />{t('comun.ayuda')}</Boton>}>{null}</Dialogo>
        {children}
      </div>
    </div>
  )
}
