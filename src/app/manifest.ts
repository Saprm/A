import type { MetadataRoute } from 'next'
import { marca } from '@/config/marca'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: marca.nombre, short_name: marca.nombre, description: marca.descripcion, lang: 'es', start_url: '/', display: 'standalone',
    background_color: '#f7f8f8', theme_color: marca.color.claro,
    icons: [
      { src: '/icono-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icono-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
