import { defineConfig } from '@playwright/test'

const puerto = 3100
export default defineConfig({
  testDir: 'recorridos',
  outputDir: 'resultados',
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
    env: { CUADRA_ENV: '.env.recorridos', PUERTO: String(puerto) }, gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
})
