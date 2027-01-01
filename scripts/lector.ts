import { cp, mkdir, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { LECTOR, VERSIONES } from '@/componentes/escaner/rutas'

// Pone en `public` las piezas que leen documentos dentro del navegador. Así no dependen de ninguna web ajena.
const paquetes = join(process.cwd(), 'node_modules'), destino = join(process.cwd(), 'public', ...LECTOR.split('/'))
for (const [nombre, v] of Object.entries(VERSIONES)) {
  const { version } = JSON.parse(await readFile(join(paquetes, nombre, 'package.json'), 'utf8')) as { version: string }
  if (version !== v) throw new Error(`${nombre} es la ${version}: cambia su versión en src/componentes/escaner/rutas.ts`)
}
await rm(join(process.cwd(), 'public', 'lector'), { recursive: true, force: true })
await mkdir(destino, { recursive: true })
const piezas: [string, string][] = [
  ['tesseract.js/dist/worker.min.js', 'worker.min.js'], ['@tesseract.js-data/spa/4.0.0_best_int/spa.traineddata.gz', 'spa.traineddata.gz'], ['pdfjs-dist/legacy/build/pdf.worker.min.mjs', 'pdf.worker.min.mjs'],
  ...['', '-simd', '-relaxedsimd'].map((x): [string, string] => [`tesseract.js-core/tesseract-core${x}-lstm.wasm.js`, `tesseract-core${x}-lstm.wasm.js`]),
  ...['cmaps', 'standard_fonts', 'wasm', 'iccs'].map((x): [string, string] => [`pdfjs-dist/${x}`, x]),
]
await Promise.all(piezas.map(([de, a]) => cp(join(paquetes, de), join(destino, a), { recursive: true })))
