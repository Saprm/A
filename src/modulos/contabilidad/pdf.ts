import PDFDocument from 'pdfkit'
import { marca } from '@/config/marca'
import { importe } from '@/modulos/dinero/calculo'
import { fecha } from '@/modulos/dinero/fechas'
import { A4, ANCHO, dibujable, fuente, GRIS, LINEA, MARGEN, PIE, TINTA } from '@/modulos/pdf'
import { t, type ClaveTexto } from '@/textos'
import { mostrarDias, type DatosCuentas, type Tabla } from './cuentas-anuales'
import type { LineaInforme } from './informes'
import { NOTAS } from './memoria'

const FALTA = '#a3341f'

/** Balance, pérdidas y ganancias, memoria, propuesta de aplicación del resultado y hoja de firmas. Lo que no está rellenado se ve. */
export async function dibujarCuentas(x: DatosCuentas): Promise<Buffer> {
  const color = x.empresa.color ?? marca.color.claro, borrador = x.faltan ? t('memoria.pdfBorrador', { n: x.faltan }) : x.cerrado ? null : t('memoria.pdfSinCerrar')
  const d = new PDFDocument({ size: 'A4', margins: { top: MARGEN, left: MARGEN, right: MARGEN, bottom: 0 }, bufferPages: true, lang: 'es-ES', font: fuente(400), info: { Title: t('memoria.titulo', { anio: x.anio }), Author: x.empresa.razonSocial, Creator: marca.nombre, Producer: marca.nombre } })
  const trozos: Buffer[] = [], fin = new Promise<Buffer>((bien, mal) => { d.on('end', () => bien(Buffer.concat(trozos))); d.on('error', mal) })
  d.on('data', (b: Buffer) => trozos.push(b))
  d.registerFont('normal', fuente(400)).registerFont('fuerte', fuente(600))
  const abajo = A4.alto - PIE - 12
  let y = MARGEN
  const letra = (tam: number, tinta = TINTA, peso: 'normal' | 'fuerte' = 'normal') => d.font(peso).fontSize(tam).fillColor(tinta)
  const nueva = () => { d.addPage(); y = MARGEN }
  const cabe = (alto: number) => { if (y + alto > abajo) nueva() }
  const raya = (tinta = LINEA, grosor = 0.6) => d.moveTo(MARGEN, y).lineTo(MARGEN + ANCHO, y).lineWidth(grosor).strokeColor(tinta).stroke()
  /** Un texto largo sigue en la página siguiente, renglón a renglón. */
  const parrafo = (texto: string, tam = 9.5, tinta = TINTA, peso: 'normal' | 'fuerte' = 'normal') => {
    for (const trozo of dibujable(texto).split('\n')) {
      letra(tam, tinta, peso)
      let linea = ''
      const poner = () => { cabe(tam * 1.5); letra(tam, tinta, peso); d.text(linea || ' ', MARGEN, y, { lineBreak: false }); y += tam * 1.5; linea = '' }
      for (const palabra of trozo.split(' ')) { const sigue = linea ? `${linea} ${palabra}` : palabra; if (d.widthOfString(sigue) > ANCHO && linea) { poner(); linea = palabra } else linea = sigue }
      poner()
    }
  }
  const titulo = (texto: string, tam = 15) => { cabe(tam * 2 + 40); parrafo(texto, tam, color, 'fuerte'); y += 4 }

  const anchos = [ANCHO - 30 - 88 * 2, 30, 88, 88]
  const celdas = (valores: string[], tam: number, tinta: string, peso: 'normal' | 'fuerte', sangria = 0) => {
    letra(tam, tinta, peso)
    const alto = Math.max(...valores.map((v, i) => d.heightOfString(dibujable(v) || ' ', { width: anchos[i]! - (i ? 0 : sangria) })))
    if (y + alto > abajo) nueva()
    letra(tam, tinta, peso)
    let equis = MARGEN
    valores.forEach((v, i) => { d.text(dibujable(v), equis + (i ? 0 : sangria), y, { width: anchos[i]! - (i ? 0 : sangria), align: i ? 'right' : 'left' }); equis += anchos[i]! })
    y += alto
  }
  const informe = (lineas: LineaInforme[], ahora: string, antes: string) => {
    celdas(['', t('memoria.pdfNota'), ahora, antes], 8, GRIS, 'normal'); y += 3; raya(color, 1); y += 5
    for (const l of lineas) {
      const fuerte = l.nivel < 2
      if (fuerte) y += 3
      celdas([t(`modelos.${l.id}` as ClaveTexto), NOTAS[l.id] ?? '', importe(l.ahora), importe(l.antes)], l.nivel === 0 ? 10 : 9, l.nivel === 3 ? GRIS : TINTA, fuerte ? 'fuerte' : 'normal', l.nivel > 1 ? (l.nivel - 1) * 10 : 0)
      y += 3
      if (fuerte) { raya(); y += 3 }
    }
    y += 10
  }
  const tabla = (c: Tabla) => {
    if (!c.filas.length) { if (!c.nota) parrafo(t('memoria.sinTabla'), 9, GRIS) } else {
      const n = c.cabecera.length, w = Math.min(88, (ANCHO - 120) / n), primera = ANCHO - w * n
      const fila = (nombre: string, valores: string[], peso: 'normal' | 'fuerte', tinta = TINTA) => {
        letra(n > 5 ? 7.5 : 8.5, tinta, peso)
        const alto = Math.max(d.heightOfString(dibujable(nombre) || ' ', { width: primera - 6 }), 11)
        if (y + alto > abajo) { nueva(); letra(n > 5 ? 7.5 : 8.5, tinta, peso) }
        d.text(dibujable(nombre), MARGEN, y, { width: primera - 6 })
        valores.forEach((v, i) => d.text(v, MARGEN + primera + w * i, y, { width: w, align: 'right', lineBreak: false }))
        y += alto + 3
      }
      cabe(50); fila('', c.cabecera, 'normal', GRIS); raya(color, 1); y += 4
      for (const f of c.filas) { fila(f.nombre, f.importes.map((v) => importe(v)), f.fuerte ? 'fuerte' : 'normal'); raya(); y += 4 }
    }
    if (c.nota) parrafo(c.nota, 9, GRIS)
    y += 8
  }

  // Portada
  d.rect(0, 0, A4.ancho, 6).fill(color)
  y = 250; parrafo(t('memoria.pdfPortada'), 24, TINTA, 'fuerte'); y += 4; parrafo(t('memoria.pdfEjercicio', { anio: x.anio }), 15, color, 'fuerte'); y += 30
  parrafo(x.empresa.razonSocial, 14, TINTA, 'fuerte'); y += 2
  for (const l of [`${t('pdf.nif')}: ${x.empresa.nif ?? ''}`, x.empresa.direccion, [x.empresa.codigoPostal, x.empresa.municipio].filter(Boolean).join(' ')]) if (l) parrafo(l, 10, GRIS)
  if (borrador) { y += 20; parrafo(borrador, 11, FALTA, 'fuerte') }

  nueva(); titulo(t('balances.situacion')); informe(x.balance.activo, fecha(x.balance.dia), fecha(x.balance.antes)); cabe(250); informe(x.balance.pasivo, fecha(x.balance.dia), fecha(x.balance.antes))
  nueva(); titulo(t('balances.resultado')); informe(x.resultado.lineas, String(x.anio), String(x.anio - 1))

  nueva(); titulo(t('memoria.pdfMemoria', { anio: x.anio }))
  for (const [i, a] of x.apartados.filter((y) => y.id !== 'firma').entries()) {
    y += 8; titulo(`${i + 1}. ${t(`memoria.${a.id}` as ClaveTexto)}`, 12)
    if (a.tabla) tabla(a.tabla)
    for (const c of a.campos) {
      const nombre = t(`memoria.c_${c.clave}` as ClaveTexto)
      cabe(44); parrafo(nombre, 9.5, TINTA, 'fuerte')
      if (c.valor.trim()) parrafo(c.valor); else parrafo(t('memoria.pdfFalta', { nombre: nombre.toLowerCase() }), 9.5, FALTA)
      y += 6
    }
    if (a.pago) {
      cabe(70); parrafo(t('memoria.pagoLey'), 9.5, TINTA, 'fuerte'); y += 2
      parrafo(`${t('memoria.pago')}. ${x.anio}: ${mostrarDias(a.pago.ahora) || t('memoria.sinCompras').toLowerCase()}. ${x.anio - 1}: ${mostrarDias(a.pago.antes) || t('memoria.sinCompras').toLowerCase()}.`)
    }
  }

  if (x.reparto) {
    nueva(); titulo(t('memoria.reparto')); const r = x.reparto
    tabla({ cabecera: [t('memoria.base')], filas: [{ nombre: t('memoria.ganancias'), importes: [x.base.resultado], fuerte: true }] })
    tabla({ cabecera: [t('memoria.distribucion')], filas: [...(x.base.resultado < 0n ? [{ nombre: t('memoria.alAnioSiguiente'), importes: [x.base.resultado] }] : ([['legal', r.legal], ['perdidas', r.perdidas], ['dividendos', r.dividendos], ['voluntarias', r.voluntarias]] as const).filter(([, v]) => v).map(([k, v]) => ({ nombre: t(`memoria.${k}`), importes: [v] }))), { nombre: t('contabilidad.total'), importes: [x.base.resultado], fuerte: true }] })
    y += 10
  } else nueva()

  // Firmas: una línea para cada uno
  const firma = new Map(x.apartados.find((a) => a.id === 'firma')!.campos.map((c) => [c.clave, c.valor.trim()])), dia = firma.get('firma_fecha')
  cabe(150); y += 10
  const lugar = [firma.get('firma_lugar'), dia && fecha(dia)]
  parrafo(lugar.map((v) => v || t('memoria.pdfFaltaCorto')).join(', '), 10, lugar.every(Boolean) ? TINTA : FALTA); y += 6
  parrafo(t('memoria.pdfFirmaDe'), 9.5, GRIS)
  for (const nombre of (firma.get('firma_nombres') || t('memoria.pdfFaltaCorto')).split('\n').filter((v) => v.trim())) { cabe(74); y += 44; d.moveTo(MARGEN, y).lineTo(MARGEN + 220, y).lineWidth(0.7).strokeColor(GRIS).stroke(); y += 5; parrafo(nombre, 9.5, firma.get('firma_nombres') ? TINTA : FALTA) }

  const { count } = d.bufferedPageRange()
  for (let i = 1; i < count; i++) {
    d.switchToPage(i); y = A4.alto - PIE; raya(); letra(7.5, GRIS)
    d.text(dibujable(`${x.empresa.razonSocial}, ${t('pdf.nif')} ${x.empresa.nif ?? ''}. ${t('memoria.titulo', { anio: x.anio })}. ${t('memoria.euros')}.`), MARGEN, y + 8, { width: ANCHO - 90, height: 22, ellipsis: true })
    if (borrador) { letra(7.5, FALTA, 'fuerte'); d.text(borrador, MARGEN, y + 20, { lineBreak: false }) }
    letra(7.5, GRIS); d.text(t('pdf.pagina', { n: i + 1, de: count }), MARGEN + ANCHO - 80, y + 8, { width: 80, align: 'right', lineBreak: false })
  }
  d.end()
  return fin
}
