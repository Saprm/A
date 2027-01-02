import path from 'node:path'

// Lo común a todos los documentos en PDF
export const A4 = { ancho: 595.28, alto: 841.89 }
export const MARGEN = 46
export const ANCHO = A4.ancho - MARGEN * 2
export const PIE = 58
export const GRIS = '#56635f', TINTA = '#16201f', LINEA = '#dde3e2'

export const fuente = (peso: 400 | 600) => path.join(/* turbopackIgnore: true */ process.cwd(), 'node_modules/@fontsource/inter/files', `inter-latin-${peso}-normal.woff`)

const SIN_DIBUJO = /[^\n\u0020-\u00ff\u0131\u0152\u0153\u2010-\u2026\u20ac\u2122\u2212]/g
/** La letra del PDF cubre Europa occidental. Lo que no puede dibujar se escribe con su letra más parecida. */
export const dibujable = (s: string) => s.replace(SIN_DIBUJO, (l) => ({ ł: 'l', Ł: 'L', đ: 'd', Đ: 'D', '\t': ' ', '\r': '' })[l] ?? l.normalize('NFD').replace(/\p{M}/gu, '').replace(SIN_DIBUJO, '?'))
