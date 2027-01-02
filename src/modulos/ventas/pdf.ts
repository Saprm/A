import fs from 'node:fs/promises'
import path from 'node:path'
import PDFDocument from 'pdfkit'
import { entorno } from '@/config/entorno'
import { marca } from '@/config/marca'
import { euros, importe, numero } from '@/modulos/dinero/calculo'
import { fecha } from '@/modulos/dinero/fechas'
import { ibanEnGrupos } from '@/modulos/iban'
import { esUE, PAISES } from '@/modulos/paises'
import { t } from '@/textos'
import { textoLimite } from '@/modulos/previos/tipos'
import type { Previo } from '@/modulos/previos/servicio'
import { enUnaLinea, type Entrega } from '@/modulos/contactos/tipos'
import type { Factura } from './servicio'
import { descuentosDe } from './textos'
import type { Fiscal, GrupoIva } from './tipos'

const A4 = { ancho: 595.28, alto: 841.89 }
const MARGEN = 46
const ANCHO = A4.ancho - MARGEN * 2
const PIE = 58
const GRIS = '#56635f', TINTA = '#16201f', LINEA = '#dde3e2'

const fuente = (peso: 400 | 600) => path.join(/* turbopackIgnore: true */ process.cwd(), 'node_modules/@fontsource/inter/files', `inter-latin-${peso}-normal.woff`)

const SIN_DIBUJO = /[^\n\u0020-\u00ff\u0131\u0152\u0153\u2010-\u2026\u20ac\u2122\u2212]/g
/** La letra del PDF cubre Europa occidental. Lo que no puede dibujar se escribe con su letra más parecida. */
const dibujable = (s: string) => s.replace(SIN_DIBUJO, (l) => ({ ł: 'l', Ł: 'L', đ: 'd', Đ: 'D', '\t': ' ', '\r': '' })[l] ?? l.normalize('NFD').replace(/\p{M}/gu, '').replace(SIN_DIBUJO, '?'))
const domicilio = (f: Fiscal) => [f.direccion, [f.codigoPostal, f.municipio].filter(Boolean).join(' '), f.provincia !== f.municipio ? f.provincia : null, f.pais && f.pais !== 'ES' ? PAISES[f.pais] : null].filter(Boolean) as string[]

type Dibujable = Pick<Factura, 'codigo' | 'emisor' | 'cliente' | 'fecha' | 'desglose' | 'preciosConIva' | 'cuotaRetencion' | 'retencionPct' | 'total' | 'notas' | 'formaPago' | 'descuento' | 'tipoDescuento' | 'base' | 'cuotaIva' | 'suplidos'> & { lineas: Omit<Factura['lineas'][number], 'reparto'>[] }
  & { titulo: string; final: boolean; creado: Date | null; fechas: [string, string][]; rectifica?: { codigo: string; fecha: string; motivo: string }; vencimientos: { fecha: string; importe: bigint }[]; clienteOpcional?: boolean; legales?: string[]; sinPrecios?: boolean; firma?: boolean; entrega?: Entrega | null }

/** Dibuja la factura solo con su copia fija: la misma factura da siempre el mismo documento. */
export const dibujarPdf = (f: Factura) => dibujar({
  ...f, final: f.estado === 'emitida', creado: f.emitidaEn, titulo: f.codigo ? t(f.clase === 'factura' ? 'ventas.factura' : `pdf.${f.clase}`, { codigo: f.codigo }) : '',
  fechas: f.fechaOperacion && f.fechaOperacion !== f.fecha ? [[t('pdf.fechaOperacion'), f.fechaOperacion]] : [], clienteOpcional: f.clase !== 'factura',
  rectifica: f.original ? { codigo: f.original.codigo, fecha: f.original.fecha, motivo: t(`motivos.${f.motivo!}`) } : undefined, vencimientos: f.clase === 'factura' ? f.vencimientos.filter((v) => v.propio) : [],
})

/** Presupuestos, proformas, pedidos y albaranes. Un albarán puede ir sin precios. */
export const dibujarPrevio = (d: Previo, sinPrecios = false) => dibujar({
  ...d, final: d.estado !== 'borrador', creado: d.actualizadoEn, titulo: `${t(`clases.${d.clase}`)} ${d.codigo ?? ''}`, vencimientos: [], sinPrecios: sinPrecios && d.clase === 'albaran', firma: d.clase === 'albaran',
  fechas: d.fechaLimite ? [[t(textoLimite(d.clase)), d.fechaLimite]] : [], legales: d.clase === 'contrato' ? [t('pdf.cadaCuota', { cada: t(`periodos.m${d.cadaMeses as 1}`).toLowerCase() })] : d.clase === 'proforma' ? [t('pdf.noEsFactura')] : [],
})

async function dibujar(f: Dibujable): Promise<Buffer> {
  const emitida = f.final, { titulo } = f
  const color = f.emisor.color ?? marca.color.claro
  const d = new PDFDocument({
    size: 'A4', margins: { top: MARGEN, left: MARGEN, right: MARGEN, bottom: 0 }, bufferPages: true, lang: 'es-ES', font: fuente(400),
    info: { Title: emitida ? titulo : t('pdf.borrador'), Author: f.emisor.razonSocial, Creator: marca.nombre, Producer: marca.nombre, CreationDate: f.creado ?? new Date() },
  })
  const trozos: Buffer[] = []
  d.on('data', (b: Buffer) => trozos.push(b))
  const fin = new Promise<Buffer>((bien, mal) => { d.on('end', () => bien(Buffer.concat(trozos))); d.on('error', mal) })
  d.registerFont('normal', fuente(400)).registerFont('fuerte', fuente(600))
  const letra = (tam: number, tinta = TINTA, peso: 'normal' | 'fuerte' = 'normal') => d.font(peso).fontSize(tam).fillColor(tinta)
  const escribir = (texto: string, x: number, y: number, ancho: number, align: 'left' | 'right' = 'left') => { d.text(dibujable(texto), x, y, { width: ancho, align, lineGap: 1.5 }); return d.y }
  const raya = (y: number, tinta = LINEA, grosor = 0.7) => d.moveTo(MARGEN, y).lineTo(MARGEN + ANCHO, y).lineWidth(grosor).strokeColor(tinta).stroke()

  // Cabecera: logo o nombre a la izquierda; número y fechas a la derecha. En medio quedan 40 mm libres para el QR de Verifactu
  d.rect(0, 0, A4.ancho, 6).fill(color)
  let y = MARGEN - 4
  let bajoLogo = y
  if (f.emisor.logo) {
    d.image(Buffer.from(f.emisor.logo.split(',')[1]!, 'base64'), MARGEN, y, { fit: [170, 56] })
    bajoLogo = y + 62
  } else {
    letra(16, color, 'fuerte')
    bajoLogo = escribir(f.emisor.nombreComercial ?? f.emisor.razonSocial, MARGEN, y, 175) + 6
  }
  letra(18, emitida ? TINTA : GRIS, 'fuerte')
  let yd = escribir(emitida ? titulo : t('pdf.borrador'), MARGEN + 290, y, ANCHO - 290, 'right') + 4
  for (const [k, v] of [[t('pdf.fecha'), fecha(f.fecha)], ...f.fechas.map(([k, v]) => [k, fecha(v)])] as [string, string][]) {
    letra(9, GRIS)
    yd = escribir(`${k}: ${v}`, MARGEN + 290, yd, ANCHO - 290, 'right') + 1
  }

  if (f.rectifica) for (const l of [t('pdf.rectifica', { codigo: f.rectifica.codigo, fecha: fecha(f.rectifica.fecha) }), t('pdf.rectificaMotivo', { motivo: f.rectifica.motivo })]) {
    letra(9, TINTA)
    yd = escribir(l, MARGEN + 250, yd, ANCHO - 250, 'right') + 1
  }

  // Emisor y cliente
  y = Math.max(bajoLogo, yd) + 18
  const mitad = ANCHO / 2 - 12
  const parte = (titulo: string, p: Fiscal | null, x: number) => {
    letra(8.5, color, 'fuerte')
    let yy = escribir(titulo, x, y, mitad) + 2
    if (!p) { letra(9.5, GRIS); return escribir(t('ventas.sinCliente'), x, yy, mitad) }
    letra(10.5, TINTA, 'fuerte')
    yy = escribir(p.razonSocial, x, yy, mitad) + 1
    letra(9, GRIS)
    const etiquetaNif = !p.pais || p.pais === 'ES' ? 'pdf.nif' : esUE(p.pais) ? 'pdf.nifIva' : 'pdf.identificador'
    for (const l of [...(p.nif ? [`${t(etiquetaNif)}: ${p.nif}`] : []), ...domicilio(p), ...([p.email, p.telefono].filter(Boolean) as string[])]) yy = escribir(l, x, yy, mitad)
    return yy
  }
  // Un tique puede no llevar cliente
  y = Math.max(parte(t('pdf.de'), f.emisor, MARGEN), f.cliente || !f.clienteOpcional ? parte(t('pdf.para'), f.cliente, MARGEN + ANCHO / 2 + 12) : 0) + 22
  if (f.entrega) {
    letra(8.5, color, 'fuerte'); y = escribir(t('pdf.entrega'), MARGEN, y - 10, ANCHO) + 1
    letra(9.5); y = escribir(`${f.entrega.nombre}: ${enUnaLinea(f.entrega)}`, MARGEN, y, ANCHO) + 16
  }

  // Líneas
  const conDescuento = f.lineas.some((l) => Number(l.descuento) !== 0)
  const cols = f.sinPrecios ? [{ k: t('pdf.concepto'), w: ANCHO - 80 }, { k: t('pdf.cantidad'), w: 80 }] : [
    { k: t('pdf.concepto'), w: ANCHO - 60 - 78 - 62 - 78 - (conDescuento ? 48 : 0) },
    { k: t('pdf.cantidad'), w: 60 }, { k: t(f.preciosConIva ? 'pdf.precioConIva' : 'pdf.precio'), w: 78 }, ...(conDescuento ? [{ k: t('pdf.descuento'), w: 48 }] : []), { k: t('pdf.iva'), w: 62 }, { k: t('pdf.importe'), w: 78 },
  ]
  const fila = (valores: string[]) => { let x = MARGEN; let alto = 0; const y0 = y; valores.forEach((v, i) => { alto = Math.max(alto, escribir(v, x + (i ? 6 : 0), y0, cols[i]!.w - (i ? 6 : 0), i ? 'right' : 'left')); x += cols[i]!.w }); y = alto }
  const cabecera = () => { letra(8.5, color, 'fuerte'); fila(cols.map((c) => c.k)); y += 5; raya(y, color, 1); y += 7 }
  const nuevaPagina = () => { d.addPage(); y = MARGEN }
  const cabe = (alto: number) => y + alto <= A4.alto - PIE - 12
  cabecera()
  const sinIva = (g: GrupoIva) => t(g.calificacion === 'S2' ? 'pdf.inversionCorta' : g.calificacion?.startsWith('N') ? 'pdf.noSujeta' : 'pdf.exenta')
  const nombreIva = (clave: string, pct: string) => { const g = f.desglose.find((x) => x.iva === clave); return g?.mencion ? sinIva(g) : `${numero(pct)} %` }
  for (const l of f.lineas) {
    letra(9.5)
    const valores = f.sinPrecios ? [l.concepto, numero(l.cantidad)] : [l.concepto, numero(l.cantidad), numero(l.precio, 2), ...(conDescuento ? [Number(l.descuento) ? `${numero(l.descuento)} %` : ''] : []), l.tipo === 'suplido' ? t('tiposLinea.suplido') : nombreIva(l.iva, l.ivaPct), importe(l.importe)]
    const alto = d.heightOfString(dibujable(l.concepto) || ' ', { width: cols[0]!.w, lineGap: 1.5 })
    // Un concepto larguísimo puede ocupar más de una página: entonces se deja que siga
    if (!cabe(alto + 8) && alto < A4.alto / 2) { nuevaPagina(); cabecera(); letra(9.5) }
    fila(valores)
    y += 5; raya(y); y += 6
  }

  // Totales
  const xt = MARGEN + ANCHO - 250
  const exentas = [...new Set(f.desglose.map((g) => g.mencion).filter(Boolean) as string[])]
  if (!f.sinPrecios) {
    const filas: [string, string][] = [
      ...descuentosDe(f).map(([k, v]): [string, string] => [k, importe(v)]),
      ...f.desglose.flatMap((g): [string, string][] => [
        [f.desglose.length > 1 || g.mencion ? `${t('pdf.base')} (${g.mencion ? sinIva(g).toLowerCase() : `${numero(g.pct)} %`})` : t('pdf.base'), importe(BigInt(g.base))],
        ...(g.mencion ? [] : [[`${t('pdf.iva')} ${numero(g.pct)} %`, importe(BigInt(g.cuota))]] as [string, string][]),
        ...(g.recargo ? [[t('pdf.recargo', { pct: numero(g.recargoPct!) }), importe(BigInt(g.recargo))]] as [string, string][] : []),
      ]),
      ...(f.cuotaRetencion ? [[t('pdf.retencion', { pct: numero(f.retencionPct) }), importe(-f.cuotaRetencion)]] as [string, string][] : []),
      ...(f.suplidos ? [[t('ventas.suplidos'), importe(f.suplidos)]] as [string, string][] : []),
    ]
    if (!cabe(filas.length * 16 + 60)) nuevaPagina()
    y += 6
    for (const [k, v] of filas) { letra(9.5, GRIS); escribir(k, xt, y, 160); letra(9.5); y = escribir(v, xt + 160, y, 90, 'right') + 4 }
    y += 3
    d.roundedRect(xt - 10, y, 260, 30, 5).fill(color)
    letra(11, '#ffffff', 'fuerte'); escribir(t(f.rectifica ? 'pdf.totalRectificado' : 'pdf.total'), xt, y + 8.5, 120)
    letra(13, '#ffffff', 'fuerte'); escribir(euros(f.total), xt + 90, y + 7, 150, 'right')
    y += 48
  }

  // Pago, notas y menciones legales
  const bloque = (titulo: string, texto: string) => {
    letra(9)
    if (!cabe(d.heightOfString(dibujable(texto), { width: ANCHO, lineGap: 1.5 }) + 20)) nuevaPagina()
    letra(8.5, color, 'fuerte'); y = escribir(titulo, MARGEN, y, ANCHO) + 1
    letra(9); y = escribir(texto, MARGEN, y, ANCHO) + 9
  }
  if (!f.rectifica && !f.sinPrecios) bloque(t('pdf.formaPago'), [t(`formasPago.${f.formaPago}`), ...(f.formaPago === 'transferencia' && f.emisor.iban ? [`${t('pdf.iban')}: ${ibanEnGrupos(f.emisor.iban)}`] : [])].join('. '))
  if (f.vencimientos.length) bloque(t('pdf.vencimientos'), f.vencimientos.map((v) => `${fecha(v.fecha)}: ${euros(v.importe)}`).join('\n'))
  const legales = [...(f.legales ?? []), ...(f.rectifica ? [t('pdf.lineasNegativas')] : []), ...(f.sinPrecios ? [] : exentas), ...(f.preciosConIva && !f.sinPrecios ? [t('pdf.ivaIncluido')] : [])]
  if (f.notas || legales.length) bloque(t('pdf.notas'), [f.notas, ...legales].filter(Boolean).join('\n'))
  if (f.firma) {
    if (!cabe(76)) nuevaPagina()
    d.roundedRect(MARGEN, y + 4, ANCHO / 2, 68, 5).lineWidth(0.7).strokeColor(LINEA).stroke()
    letra(8.5, GRIS); escribir(t('pdf.firma'), MARGEN + 10, y + 12, ANCHO / 2 - 20)
  }

  // Pie en todas las páginas
  const { count } = d.bufferedPageRange()
  for (let i = 0; i < count; i++) {
    d.switchToPage(i)
    raya(A4.alto - PIE)
    letra(7.5, GRIS)
    d.text(dibujable(f.emisor.pie ?? `${f.emisor.razonSocial} · ${t('pdf.nif')} ${f.emisor.nif}`), MARGEN, A4.alto - PIE + 8, { width: ANCHO - 90, height: 34, ellipsis: true })
    d.text(t('pdf.pagina', { n: i + 1, de: count }), MARGEN + ANCHO - 80, A4.alto - PIE + 8, { width: 80, align: 'right', lineBreak: false })
  }
  d.end()
  return fin
}

const rutaPdf = (empresaId: string, id: string) => path.join(entorno.datos, 'archivos', 'facturas', empresaId, `${id}.pdf`)

/** El PDF guardado al emitir. Si falta el archivo, se rehace a partir de la copia fija de la factura. */
export async function pdfFactura(f: Factura): Promise<Buffer> {
  if (f.estado !== 'emitida') return dibujarPdf(f)
  const ruta = rutaPdf(f.empresaId, f.id)
  const guardado = await fs.readFile(ruta).catch(() => null)
  if (guardado) return guardado
  // Un cobro posterior no cambia el documento: los vencimientos salen siempre con su importe entero
  const nuevo = await dibujarPdf(f)
  await fs.mkdir(path.dirname(ruta), { recursive: true })
  const temporal = `${ruta}.${process.pid}.${Date.now()}`
  await fs.writeFile(temporal, nuevo)
  await fs.rename(temporal, ruta)
  return nuevo
}

/** Al borrar una empresa de ejemplo, también sus archivos. */
export const borrarPdfs = (empresaId: string) => fs.rm(path.join(entorno.datos, 'archivos', 'facturas', empresaId), { recursive: true, force: true })
