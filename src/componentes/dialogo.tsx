'use client'
import { X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import type { ReactNode } from 'react'
import { t } from '@/textos'

type Props = { titulo: string; children: ReactNode; abierto?: boolean; alCambiar?: (abierto: boolean) => void; disparador?: ReactNode; descripcion?: string }

export function Dialogo({ titulo, descripcion, children, abierto, alCambiar, disparador }: Props) {
  return (
    <Dialog.Root open={abierto} onOpenChange={alCambiar}>
      {disparador && <Dialog.Trigger asChild>{disparador}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 data-[state=closed]:animate-velo-fuera data-[state=open]:animate-velo" />
        <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center p-4">
          <Dialog.Content {...(descripcion ? {} : { 'aria-describedby': undefined })} className="pointer-events-auto max-h-full w-full max-w-lg data-[state=closed]:animate-encoger data-[state=open]:animate-crecer overflow-y-auto rounded-panel bg-panel p-6 shadow-2xl sm:p-7">
            <div className="flex items-start gap-3">
              <Dialog.Title className="flex-1 text-xl font-semibold tracking-tight">{titulo}</Dialog.Title>
              <Dialog.Close className="-m-2 grid size-11 pulsable place-items-center rounded-full hover:bg-tinte" aria-label={t('comun.cerrar')}><X size={20} aria-hidden /></Dialog.Close>
            </div>
            {descripcion && <Dialog.Description className="mt-2 text-suave">{descripcion}</Dialog.Description>}
            <div className="mt-4">{children}</div>
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
