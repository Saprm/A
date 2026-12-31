'use client'
import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { t } from '@/textos'
import { Boton } from './ui'

export function Copiar({ texto }: { texto: string }) {
  const [hecho, setHecho] = useState(false)
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl bg-tinte p-3.5">
      <code className="min-w-0 flex-1 basis-40 font-sans font-semibold break-words tabular-nums select-all">{texto}</code>
      <Boton onClick={() => navigator.clipboard.writeText(texto).then(() => setHecho(true), () => {})}>
        {hecho ? <Check size={16} className="animate-brotar" aria-hidden /> : <Copy size={16} aria-hidden />}<span aria-live="polite">{t(hecho ? 'comun.copiado' : 'comun.copiar')}</span>
      </Boton>
    </div>
  )
}
