// Genera los iconos de la aplicación a partir de src/config/marca.ts. Uso: npx tsx scripts/iconos.mjs
import { chromium } from '@playwright/test'
import { marca } from '../src/config/marca.ts'

const n = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined })
const p = await n.newPage()
for (const [lado, archivo] of [[192, 'public/icono-192.png'], [512, 'public/icono-512.png'], [180, 'src/app/apple-icon.png'], [64, 'src/app/icon.png']]) {
  await p.setViewportSize({ width: lado, height: lado })
  await p.setContent(`<body style="margin:0;background:${marca.color.claro};display:grid;place-items:center;height:100vh"><svg viewBox="0 0 24 24" width="56%" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"><path d="${marca.logo}"/></svg>`)
  await p.screenshot({ path: archivo })
}
await n.close()
