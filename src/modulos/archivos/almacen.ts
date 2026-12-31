import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { entorno } from '@/config/entorno'

/** Dónde se guardan los archivos. Hoy, una carpeta de este ordenador; en internet bastará con otro que cumpla esto. */
type Almacen = { guardar(clave: string, contenido: Buffer): Promise<void>; leer(clave: string): Promise<Buffer | null>; vaciar(prefijo: string): Promise<void> }

const ruta = (clave: string) => path.join(entorno.datos, 'archivos', ...clave.split('/'))

export const almacen: Almacen = {
  // Se escribe aparte y se cambia de nombre al final: nunca queda un archivo a medias
  async guardar(clave, contenido) {
    const destino = ruta(clave), temporal = `${destino}.${process.pid}.${Date.now()}`
    await fs.mkdir(path.dirname(destino), { recursive: true })
    await fs.writeFile(temporal, contenido)
    await fs.rename(temporal, destino)
  },
  leer: (clave) => fs.readFile(ruta(clave)).catch((e: { code?: string }) => { if (e.code === 'ENOENT') return null; throw e }),
  vaciar: (prefijo) => fs.rm(ruta(prefijo), { recursive: true, force: true }),
}

export const huellaDe = (b: Buffer) => createHash('sha256').update(b).digest('hex')
