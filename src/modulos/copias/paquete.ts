import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

/*
 * Una copia es un solo archivo cifrado (AES-256-GCM):
 *   "CUADRA01" · vector de 12 bytes · contenido cifrado · sello de 16 bytes
 * El sello detecta cualquier alteración o daño. El contenido es una sucesión de:
 *   longitud de la cabecera (4 bytes) · cabecera JSON {nombre, bytes} · datos
 */
const MARCA = Buffer.from('CUADRA01')
const INICIO = MARCA.length + 12
const SELLO = 16

export type Entrada = { nombre: string; ruta: string }

export class CopiaDanada extends Error {}

export async function empaquetar(entradas: Entrada[], destino: string, clave: string) {
  const iv = randomBytes(12)
  const cifrador = createCipheriv('aes-256-gcm', Buffer.from(clave, 'hex'), iv)
  async function* contenido() {
    for (const e of entradas) {
      const { size } = await fs.stat(e.ruta)
      const cab = Buffer.from(JSON.stringify({ nombre: e.nombre, bytes: size }))
      const largo = Buffer.alloc(4)
      largo.writeUInt32BE(cab.length)
      yield Buffer.concat([largo, cab])
      let leidos = 0
      if (size > 0) {
        for await (const trozo of createReadStream(e.ruta, { end: size - 1 })) {
          leidos += (trozo as Buffer).length
          yield trozo as Buffer
        }
      }
      if (leidos !== size) throw new Error(`El archivo ${e.nombre} cambió mientras se copiaba`)
    }
  }
  await fs.writeFile(destino, Buffer.concat([MARCA, iv]))
  await pipeline(Readable.from(contenido()), cifrador, createWriteStream(destino, { flags: 'a' }))
  await fs.appendFile(destino, cifrador.getAuthTag())
}

async function descifrado(origen: string, clave: string) {
  const f = await fs.open(origen, 'r')
  try {
    const { size } = await f.stat()
    if (size < INICIO + SELLO) throw new CopiaDanada('El archivo está incompleto o no es una copia.')
    const cab = Buffer.alloc(INICIO)
    const sello = Buffer.alloc(SELLO)
    await f.read(cab, 0, INICIO, 0)
    await f.read(sello, 0, SELLO, size - SELLO)
    if (!cab.subarray(0, MARCA.length).equals(MARCA)) throw new CopiaDanada('El archivo no es una copia de este programa.')
    const d = createDecipheriv('aes-256-gcm', Buffer.from(clave, 'hex'), cab.subarray(MARCA.length))
    d.setAuthTag(sello)
    const vacio = size === INICIO + SELLO
    return { flujo: vacio ? Readable.from([]) : createReadStream(origen, { start: INICIO, end: size - SELLO - 1 }), d }
  } finally {
    await f.close()
  }
}

/** Lee la copia entera y comprueba el sello, sin escribir nada. */
export async function verificar(origen: string, clave: string) {
  const { flujo, d } = await descifrado(origen, clave)
  try {
    await pipeline(flujo, d, async (s) => { for await (const trozo of s) void trozo })
  } catch {
    throw new CopiaDanada('La copia está dañada o la clave de recuperación no es la suya.')
  }
}

/** Comprueba la copia y, solo si está bien, la extrae en una carpeta. */
export async function desempaquetar(origen: string, carpeta: string, clave: string) {
  await verificar(origen, clave)
  const { flujo, d } = await descifrado(origen, clave)
  const raiz = path.resolve(carpeta)
  await pipeline(flujo, d, async (s) => {
    let resto: Buffer = Buffer.alloc(0)
    let salida: fs.FileHandle | null = null
    let faltan = 0
    try {
      for await (const trozo of s) {
        resto = resto.length ? Buffer.concat([resto, trozo as Buffer]) : (trozo as Buffer)
        for (;;) {
          if (salida) {
            const parte = resto.subarray(0, faltan)
            if (parte.length) await salida.writeFile(parte)
            faltan -= parte.length
            resto = resto.subarray(parte.length)
            if (faltan > 0) break
            await salida.close()
            salida = null
          }
          if (resto.length < 4) break
          const largo = resto.readUInt32BE(0)
          if (resto.length < 4 + largo) break
          const cab = JSON.parse(resto.subarray(4, 4 + largo).toString()) as { nombre: string; bytes: number }
          resto = resto.subarray(4 + largo)
          const ruta = path.resolve(raiz, cab.nombre)
          if (!ruta.startsWith(raiz + path.sep)) throw new CopiaDanada('La copia contiene una ruta no permitida.')
          await fs.mkdir(path.dirname(ruta), { recursive: true })
          salida = await fs.open(ruta, 'w')
          faltan = cab.bytes
        }
      }
    } finally {
      await salida?.close()
    }
    if (faltan > 0 || resto.length) throw new CopiaDanada('La copia está incompleta.')
  })
}
