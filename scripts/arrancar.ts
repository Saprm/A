import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { entorno } from '@/config/entorno'

// Como tarea de Windows no hay ventana donde escribir: los mensajes van a un archivo
if (process.argv.includes('--registro')) {
  const carpeta = path.join(entorno.datos, 'registro')
  fs.mkdirSync(carpeta, { recursive: true })
  const archivo = path.join(carpeta, 'programa.log')
  if ((fs.statSync(archivo, { throwIfNoEntry: false })?.size ?? 0) > 5_000_000) fs.renameSync(archivo, path.join(carpeta, 'programa-anterior.log'))
  const salida = fs.createWriteStream(archivo, { flags: 'a' })
  for (const s of [process.stdout, process.stderr]) s.write = salida.write.bind(salida) as typeof s.write
  console.log(`\n── ${new Date().toLocaleString('es-ES')} · arranque`)
}

// Solo escucha en este PC: nadie de la red puede entrar
Object.assign(process.env, { NODE_ENV: 'production' })
const next = createRequire(import.meta.url).resolve('next/dist/bin/next')
process.argv = [process.execPath, next, 'start', '-H', '127.0.0.1', '-p', process.env.PUERTO || '3000']
await import(`file://${next.split(path.sep).join('/').replace(/^([A-Za-z]:)/, '/$1')}`)
