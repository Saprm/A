import type { NextConfig } from 'next'

const cabeceras = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
]

const config: NextConfig = {
  distDir: process.env.CUADRA_DIST || '.next',
  poweredByHeader: false,
  // Volver a una pantalla recién vista es inmediato. Cualquier cambio guardado vacía esta memoria
  // Un archivo adjunto llega a 8 MB
  experimental: { staleTimes: { dynamic: 30 }, serverActions: { bodySizeLimit: '9mb' } },
  serverExternalPackages: ['pg', 'pg-boss', 'pdfkit', 'beleglint', 'nodemailer'],
  headers: async () => [{ source: '/:ruta*', headers: cabeceras }],
}
export default config
