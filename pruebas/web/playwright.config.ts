import { defineConfig, devices } from '@playwright/test'

const puerto = 3110
export default defineConfig({
  testDir: '.', outputDir: '../resultados-web', workers: 1, timeout: 60_000, reporter: 'list',
  use: { ...devices['Pixel 7'], actionTimeout: 8_000, baseURL: `http://localhost:${puerto}`, locale: 'es-ES', timezoneId: 'Europe/Madrid', launchOptions: { executablePath: process.env.CHROMIUM || undefined } },
  webServer: {
    command: 'npx tsx pruebas/web/servidor.ts', cwd: '../..', url: `http://localhost:${puerto}/api/salud`, timeout: 60_000, reuseExistingServer: false,
    env: { PORT: String(puerto) }, gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
})
