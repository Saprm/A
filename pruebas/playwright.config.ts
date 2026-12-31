import { defineConfig } from '@playwright/test'

// PARTE=2 usa otra base de datos, otro puerto y otra carpeta: así se pueden repartir los recorridos a la vez
const parte = Number(process.env.PARTE) || 0
const puerto = 3100 + parte
export default defineConfig({
  testDir: 'recorridos',
  outputDir: parte ? `resultados/parte-${parte}` : 'resultados',
  workers: 1,
  timeout: 150_000,
  reporter: 'list',
  use: {
    actionTimeout: 8_000, screenshot: 'only-on-failure',
    baseURL: `http://localhost:${puerto}`, locale: 'es-ES', timezoneId: 'Europe/Madrid', viewport: { width: 1280, height: 900 },
    launchOptions: { executablePath: process.env.CHROMIUM || undefined },
  },
  webServer: {
    // Requiere haber compilado antes: npm run build
    command: 'npx tsx pruebas/servidor.ts', cwd: '..', url: `http://localhost:${puerto}/api/salud`, timeout: 60_000, reuseExistingServer: false,
    env: { CUADRA_ENV: parte ? `.env.recorridos-${parte}` : '.env.recorridos', PUERTO: String(puerto) }, gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
})
