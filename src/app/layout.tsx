import '@fontsource-variable/inter'
import type { Metadata, Viewport } from 'next'
import { cookies } from 'next/headers'
import type { CSSProperties, ReactNode } from 'react'
import { marca } from '@/config/marca'
import './globals.css'

export const metadata: Metadata = { title: { default: marca.nombre, template: `%s · ${marca.nombre}` }, description: marca.descripcion }
export const viewport: Viewport = { themeColor: [{ media: '(prefers-color-scheme: light)', color: '#f7f8f8' }, { media: '(prefers-color-scheme: dark)', color: '#101414' }] }

export default async function Raiz({ children }: { children: ReactNode }) {
  const tema = (await cookies()).get('tema')?.value
  return (
    <html lang="es" data-tema={tema === 'claro' || tema === 'oscuro' ? tema : undefined} suppressHydrationWarning
      style={{ '--principal': `light-dark(${marca.color.claro}, ${marca.color.oscuro})` } as CSSProperties}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  )
}
