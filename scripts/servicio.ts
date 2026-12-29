import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'

const ejecutar = promisify(execFile)
const TAREA = 'Cuadra'
const windows = process.platform === 'win32'
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))
const url = () => `http://127.0.0.1:${process.env.PUERTO || '3000'}/api/salud`

export async function salud(): Promise<{ estado: string; pid?: number } | null> {
  try {
    const r = (await (await fetch(url(), { signal: AbortSignal.timeout(3000) })).json()) as { programa?: string; estado: string; pid?: number }
    return r.programa === 'cuadra' ? r : null
  } catch {
    return null
  }
}

/** Para el programa. Devuelve si estaba en marcha. */
export async function parar() {
  const s = await salud()
  if (!s) return false
  if (windows) await ejecutar('schtasks', ['/End', '/TN', TAREA]).catch(() => {})
  await esperar(1000)
  const sigue = await salud()
  if (sigue?.pid) process.kill(sigue.pid)
  for (let i = 0; i < 30; i++) {
    if (!(await salud())) return true
    await esperar(500)
  }
  throw new Error('No se ha podido parar el programa.')
}

/** Lo pone en marcha y espera a que responda con su base de datos. */
export async function arrancar() {
  if (windows) await ejecutar('schtasks', ['/Run', '/TN', TAREA])
  else spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'scripts/arrancar.ts', '--registro'], { detached: true, stdio: 'ignore' }).unref()
  for (let i = 0; i < 60; i++) {
    if ((await salud())?.estado === 'en marcha') return
    await esperar(1000)
  }
  throw new Error('El programa no responde después de arrancarlo.')
}
