import type { ReactNode } from 'react'
import { Logo, Panel } from '@/componentes/ui'

export default function Acceso({ children }: { children: ReactNode }) {
  return (
    <main className="entrada mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-10">
      <Logo className="px-2" /><Panel>{children}</Panel>
    </main>
  )
}
