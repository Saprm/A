'use client'
import { Boton, estiloTitulo } from '@/componentes/ui'
import { t } from '@/textos'

export default function Fallo({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-start justify-center gap-4 p-6">
      <h1 className={estiloTitulo}>{t('fallo.titulo')}</h1><p className="text-suave">{t('fallo.texto')}</p>
      <Boton tono="principal" onClick={reset}>{t('fallo.boton')}</Boton>
    </main>
  )
}
