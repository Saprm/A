import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// PARTE=2 usa otra base de datos y otro archivo: así se pueden repartir los archivos de prueba a la vez
const parte = process.env.PARTE ? `-${Number(process.env.PARTE)}` : ''

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    projects: [
      { extends: true, test: { name: 'unidad', include: ['pruebas/unidad/**/*.test.ts'] } },
      {
        extends: true,
        test: {
          name: 'integracion', include: ['pruebas/integracion/**/*.test.ts'], globalSetup: 'pruebas/preparar.ts',
          env: { CUADRA_ENV: `.env.pruebas${parte}` }, fileParallelism: false, testTimeout: 60_000, hookTimeout: 60_000,
        },
      },
    ],
  },
})
