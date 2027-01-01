import type { PDFDocumentLoadingTask, PDFPageProxy } from 'pdfjs-dist'
import type { Worker } from 'tesseract.js'
import { enLineas, type Trozo } from '@/modulos/escaner/lineas'
import type { LineaTexto, TipoArchivo } from '@/modulos/escaner/tipos'
import { LECTOR } from './rutas'

// Lee documentos dentro del navegador, gratis y sin enviarlos a nadie más que a este programa.

/** Lado largo, en puntos, con el que se reconoce una página. Más no lee mejor y en un móvil agota la memoria. */
const LADO = 2400
const PAGINAS_TEXTO = 10, PAGINAS_IMAGEN = 4

export async function abrirPdf(datos: Blob): Promise<PDFDocumentLoadingTask> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc = `${LECTOR}/pdf.worker.min.mjs`
  return pdfjs.getDocument({ data: new Uint8Array(await datos.arrayBuffer()), cMapUrl: `${LECTOR}/cmaps/`, standardFontDataUrl: `${LECTOR}/standard_fonts/`, wasmUrl: `${LECTOR}/wasm/`, iccUrl: `${LECTOR}/iccs/` }) as unknown as PDFDocumentLoadingTask
}

async function textoDe(pagina: PDFPageProxy) {
  const { items } = await pagina.getTextContent(), alto = pagina.getViewport({ scale: 1 }).height
  return enLineas(items.flatMap((i): Trozo[] => {
    if (!('str' in i) || !i.str.trim()) return []
    const [, b, c, d, x, y] = i.transform as number[], cuerpo = Math.hypot(c!, d!)
    // El texto girado es un sello o un margen
    return Math.abs(b!) > 0.1 ? [] : [{ texto: i.str, x: x!, y: alto - y! - cuerpo, ancho: i.width, alto: cuerpo, confianza: 100 }]
  }))
}

const lienzo = (ancho: number, alto: number) => Object.assign(document.createElement('canvas'), { width: Math.round(ancho), height: Math.round(alto) })
export async function dibujar(pagina: PDFPageProxy, ancho: number, donde = lienzo(1, 1)) {
  const vista = pagina.getViewport({ scale: ancho / pagina.getViewport({ scale: 1 }).width })
  donde.width = Math.round(vista.width); donde.height = Math.round(vista.height)
  const tarea = pagina.render({ canvas: donde, viewport: vista })
  return { donde, tarea }
}

/** Las fotos llegan giradas según cómo se cogió el móvil: el navegador ya las endereza al abrirlas. */
async function aLienzo(foto: Blob, lado = LADO) {
  const i = await createImageBitmap(foto), e = Math.min(1, lado / Math.max(i.width, i.height)), c = lienzo(i.width * e, i.height * e), d = c.getContext('2d')!
  d.fillStyle = '#fff'
  d.fillRect(0, 0, c.width, c.height)
  d.drawImage(i, 0, 0, c.width, c.height)
  i.close()
  return c
}
/** Deja la foto en un formato y un tamaño que el programa admite. Si ya lo está, no la toca. */
export async function prepararFoto(f: Blob, tope: number): Promise<Blob> {
  if (!/^image\//.test(f.type) || (f.size <= tope && /^image\/(jpeg|png|webp)$/.test(f.type))) return f
  const c = await aLienzo(f, 3200), b = await new Promise<Blob | null>((bien) => c.toBlob(bien, 'image/jpeg', 0.85))
  c.width = 0
  if (!b) throw new Error('foto')
  return b
}

// ─── Reconocer ───

let worker: Promise<Worker> | undefined, avance: (x: number) => void = () => {}
const encender = () => (worker ??= (async () => {
  const { createWorker, PSM } = await import('tesseract.js')
  const w = await createWorker('spa', 1, { workerPath: `${LECTOR}/worker.min.js`, corePath: LECTOR, langPath: LECTOR, workerBlobURL: false, logger: (m) => { if (m.status === 'recognizing text') avance(m.progress) } })
  // Sin suponer columnas: las líneas se vuelven a montar después por su altura. Así no se pierden los importes sueltos a la derecha
  await w.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, preserve_interword_spaces: '1' })
  return w
})().catch((e: unknown) => { worker = undefined; throw e }))
/** Devuelve la memoria, que en un móvil es mucha. */
export const apagar = async () => { const w = worker; worker = undefined; await (await w?.catch(() => undefined))?.terminate() }

async function reconocer(c: HTMLCanvasElement): Promise<LineaTexto[]> {
  const { data } = await (await encender()).recognize(c, { rotateAuto: true }, { blocks: true, text: false })
  return enLineas((data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words))).map(({ text, confidence, bbox: { x0, x1, y0, y1 } }) => ({ texto: text, confianza: confidence, x: x0, y: y0, ancho: x1 - x0, alto: y1 - y0 })))
}
/** Cuánto texto de verdad hay: una hoja tumbada da muchas líneas sin sentido. */
const provecho = (l: LineaTexto[]) => l.reduce((s, x) => s + (x.confianza >= 70 ? x.texto.match(/[\p{L}\d]/gu)?.length ?? 0 : 0), 0)
function girar(c: HTMLCanvasElement, cuartos: number) {
  const g = cuartos % 2 ? lienzo(c.height, c.width) : lienzo(c.width, c.height), d = g.getContext('2d')!
  d.translate(g.width / 2, g.height / 2)
  d.rotate((cuartos * Math.PI) / 2)
  d.drawImage(c, -c.width / 2, -c.height / 2)
  return g
}
async function leerImagen(c: HTMLCanvasElement) {
  let mejor = await reconocer(c)
  for (const cuartos of [1, 3, 2]) {
    if (provecho(mejor) >= 60) break
    const g = girar(c, cuartos), otra = await reconocer(g)
    g.width = 0
    if (provecho(otra) > provecho(mejor)) mejor = otra
  }
  c.width = 0
  return mejor
}

export type Lectura = { modo: 'texto' | 'imagen'; lineas: LineaTexto[] }
/** `avisar` recibe de 0 a 1. */
export async function leerDocumento(datos: Blob, tipo: TipoArchivo, avisar: (x: number) => void): Promise<Lectura> {
  if (tipo !== 'pdf') {
    avance = avisar
    return { modo: 'imagen', lineas: await leerImagen(await aLienzo(datos)) }
  }
  const tarea = await abrirPdf(datos)
  try {
    const pdf = await tarea.promise, lineas: LineaTexto[] = []
    for (let n = 1; n <= Math.min(pdf.numPages, PAGINAS_TEXTO); n++) lineas.push(...await textoDe(await pdf.getPage(n)))
    // Un escaneado puede traer un sello o un pie como texto: sin ningún importe, no vale
    if (provecho(lineas) >= 40 && lineas.some((l) => /\d[.,]\d{2}(?!\d)/.test(l.texto))) return { modo: 'texto', lineas }
    const cuantas = Math.min(pdf.numPages, PAGINAS_IMAGEN), vistas: LineaTexto[] = []
    for (let n = 1; n <= cuantas; n++) {
      avance = (x) => avisar((n - 1 + x) / cuantas)
      const pagina = await pdf.getPage(n), { width, height } = pagina.getViewport({ scale: 1 }), { donde, tarea: dibujo } = await dibujar(pagina, width * (LADO / Math.max(width, height)))
      await dibujo.promise
      vistas.push(...await leerImagen(donde))
    }
    return { modo: 'imagen', lineas: vistas }
  } finally { await tarea.destroy() }
}
