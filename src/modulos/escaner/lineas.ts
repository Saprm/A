import type { LineaTexto } from './tipos'

/** Un trozo de texto con su sitio en la página, medido desde arriba a la izquierda. */
export type Trozo = { texto: string; x: number; y: number; ancho: number; alto: number; confianza: number }

/** Junta los trozos que están a la misma altura. Un hueco grande entre ellos separa columnas y se escribe con tres espacios. */
export function enLineas(trozos: Trozo[]): LineaTexto[] {
  const filas: { centro: number; alto: number; suyos: Trozo[] }[] = []
  for (const s of trozos.filter((x) => x.texto.trim() && x.alto > 0).sort((a, b) => a.y + a.alto / 2 - b.y - b.alto / 2)) {
    const centro = s.y + s.alto / 2, fila = filas.slice(-4).filter((f) => Math.abs(f.centro - centro) < Math.min(f.alto, s.alto) * 0.5).sort((a, b) => Math.abs(a.centro - centro) - Math.abs(b.centro - centro))[0]
    if (!fila) { filas.push({ centro, alto: s.alto, suyos: [s] }); continue }
    fila.suyos.push(s)
    fila.centro += (centro - fila.centro) / fila.suyos.length
    fila.alto = Math.max(fila.alto, s.alto)
  }
  return filas.map(({ alto, suyos }) => {
    let texto = '', fin = 0
    for (const s of suyos.sort((a, b) => a.x - b.x)) {
      const hueco = s.x - fin
      texto += (!texto ? '' : hueco > alto * 1.2 ? '   ' : hueco > alto * 0.12 || /^\s/.test(s.texto) ? ' ' : '') + s.texto.trim()
      fin = Math.max(fin, s.x + s.ancho)
      if (/\s$/.test(s.texto)) fin -= alto * 0.13
    }
    // Lo que importa de una línea son sus cifras: vale la menos segura
    const cifras = suyos.filter((s) => /\d/.test(s.texto)), cuentan = cifras.length ? cifras : suyos
    return { texto, confianza: Math.round(cifras.length ? Math.min(...cuentan.map((s) => s.confianza)) : cuentan.reduce((a, s) => a + s.confianza, 0) / cuentan.length) }
  })
}
