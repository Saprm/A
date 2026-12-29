import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import '@/config/entorno'

// Solo escucha en este PC: nadie de la red puede entrar
const next = createRequire(import.meta.url).resolve('next/dist/bin/next')
const hijo = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', process.env.PUERTO || '3000'], {
  stdio: 'inherit', windowsHide: true, env: { ...process.env, NODE_ENV: 'production' },
})
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => hijo.kill(s))
hijo.on('exit', (c) => process.exit(c ?? 1))
