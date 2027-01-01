import { cuotaDe, desdeTotal } from '@/modulos/compras/calculo'
import { aCentimos } from '@/modulos/dinero/calculo'
import { esFecha, hoy } from '@/modulos/dinero/fechas'
import { esNifPersona, normalizarNif, revisarNifContacto } from '@/modulos/nif/calculo'
import { UNION_EUROPEA } from '@/modulos/paises'
import type { Duda, Leido, LineaTexto, ProveedorLeido } from './tipos'

// Saca los datos de una factura o un tique a partir de su texto. Reglas fijas, sin IA: todo lo que propone lo revisa una persona.

const llano = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const abs = (x: bigint) => (x < 0n ? -x : x)
/** Por debajo, el reconocimiento de la imagen no es de fiar. */
const FIABLE = 75

// ─── Importes ───

type Cifra = { v: bigint; linea: number }
const CIFRA = /(?<![\d.,/])([-−]\s?)?(?:(\d{1,3}(?:[. ]\d{3})+|\d+),\s?(\d{2})|(\d{1,3}(?:,\d{3})+|\d+)\.(\d{2}))(?!\s?%|\d|[.,/-]\d)/g
const ENTERA = /(?<![\d.,/])([-−]\s?)?(\d{1,6})\s?€/g
function cifrasDe(texto: string): bigint[] {
  const r: [number, bigint][] = []
  for (const m of texto.matchAll(CIFRA)) r.push([m.index, aCentimos(`${m[1] ? '-' : ''}${(m[2] ?? m[4]!).replace(/[., ]/g, '')}.${m[3] ?? m[5]}`)])
  for (const m of texto.matchAll(ENTERA)) r.push([m.index, aCentimos(`${m[1] ? '-' : ''}${m[2]}`)])
  return r.sort((a, b) => a[0] - b[0]).map((x) => x[1])
}

/** Cuánto se parece una línea a la del total. */
function esTotal(l: string) {
  if (/sub\s?-?total|total\s*(?:base|b\.?\s?i|iva|impuest|bruto|irpf|reten|descuent|dto|articul|linea|unidad|cuota|horas|kg)|cambio|entregado/.test(l)) return 0
  if (/total\s*(?:de\s*)?(?:la\s*)?(?:a\s*pagar|factura|documento|ticket|tique|con\s*iva|iva\s*incl|importe|general|compra|eur|€)|importe\s*total|total\s*importe|liquido|importe\s*a\s*pagar|\ba\s*pagar\b|amount\s*due|gesamtbetrag|grand\s*total/.test(l)) return 5
  return /\btotal\b/.test(l) ? 3 : 0
}

const PCT = ['21', '10', '4'], RETENCIONES = ['15', '7', '19', '2', '1']
type Grupo = { pct: string; base: bigint; cuota: bigint }
type Hallazgo = { puntos: number; total: bigint; grupos: Grupo[]; exenta: bigint; retencion: { pct: string; cuota: bigint } | null }

/** Busca las bases, las cuotas y la retención que, sumadas, dan uno de los totales del papel: así las cifras se comprueban unas a otras. */
function cuentas(lineas: string[], cifras: Cifra[]) {
  const texto = lineas.join('\n'), impresos = new Set([...texto.matchAll(/(\d{1,2})(?:[.,]0{1,2})?\s?%/g)].map((m) => m[1]!))
  for (const m of texto.matchAll(/iva\D{0,12}\b(21|10|4)\b(?![.,]\d)/g)) impresos.add(m[1]!)
  const peso = new Map<bigint, number>()
  lineas.forEach((l, i) => {
    const p = esTotal(l)
    if (!p) return
    // El importe suele ir al final de la línea; si no hay ninguno, es una cabecera y está en la de abajo
    const suyas = cifras.filter((c) => c.linea === i), v = suyas.at(-1) ?? cifras.filter((c) => c.linea === i + 1).at(-1)
    if (v) peso.set(v.v, Math.max(peso.get(v.v) ?? 0, suyas.length ? p : p - 1))
  })
  const distintas = [...new Set(cifras.map((c) => abs(c.v)))].filter((x) => x > 0n).sort((a, b) => (a < b ? 1 : -1)).slice(0, 70), hay = new Set(distintas)
  const vale = (t: bigint) => Math.max(peso.get(t) ?? 0, peso.get(-t) ?? 0)
  const casi = (x: bigint, margen = 1n) => distintas.find((y) => abs(y - x) <= margen)
  const pares = PCT.map((pct): Grupo[] => distintas.flatMap((base) => {
    const c = casi(cuotaDe(base, pct), 2n)
    return c !== undefined && base >= 20n && c < base ? [{ pct, base, cuota: c }] : []
  }).slice(0, 12))
  const conRetencion = /irpf|retenci/.test(texto), exento = /exent|no suj|0\s?%|suplido/.test(texto)
  const hallazgos: Hallazgo[] = []
  const probar = (grupos: Grupo[]) => {
    const base = grupos.reduce((s, g) => s + g.base, 0n), suma = base + grupos.reduce((s, g) => s + g.cuota, 0n)
    const retenciones = conRetencion ? RETENCIONES.flatMap((pct) => { const cuota = casi(cuotaDe(base, pct)); return cuota ? [{ pct, cuota }] : [] }) : []
    for (const retencion of [null, ...retenciones]) for (const exenta of exento ? [0n, ...distintas.slice(0, 30)] : [0n]) {
      const total = suma + exenta - (retencion?.cuota ?? 0n)
      if (!hay.has(total) || (exenta && (exenta === total || grupos.some((g) => g.base === exenta || g.cuota === exenta)))) continue
      const puntos = vale(total) * 20 + grupos.filter((g) => impresos.has(g.pct)).length * 6 - grupos.filter((g) => !impresos.has(g.pct)).length * 8 + (retencion ? (impresos.has(retencion.pct) ? 9 : 2) : 0) - (exenta ? 4 : 0) + Math.min(5, String(total).length)
      hallazgos.push({ puntos, total, grupos, exenta, retencion })
    }
  }
  const [a, b, c] = [[null, ...pares[0]!], [null, ...pares[1]!], [null, ...pares[2]!]]
  for (const x of a!) for (const y of b!) for (const z of c!) { const g = [x, y, z].filter((v) => v !== null); if (g.length) probar(g) }
  const mejor = hallazgos.reduce<Hallazgo | null>((m, x) => (!m || x.puntos > m.puntos || (x.puntos === m.puntos && x.total > m.total) ? x : m), null)
  const [mayor] = [...peso].sort((x, y) => y[1] - x[1] || (abs(x[0]) < abs(y[0]) ? 1 : -1))
  return { mejor, impresos, rotulado: mayor?.[0] ?? null, vale, negativo: [...peso.keys()].some((x) => x < 0n) || (/abono|rectificativa|devolucion/.test(texto) && cifras.some((x) => x.v < 0n)) }
}

// ─── Fechas ───

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const FECHA = new RegExp(`(?<![\\d.,/-])(?:(\\d{4})[-/.](\\d{1,2})[-/.](\\d{1,2})|(\\d{1,2})\\s?[-/.]\\s?(\\d{1,2})\\s?[-/.]\\s?(\\d{4}|\\d{2})|(\\d{1,2})\\s*(?:de\\s+|[-/ ])(${MESES.map((m) => `${m.slice(0, 3)}(?:${m.slice(3)}|t)?`).join('|')})\\.?\\s*(?:de\\s+|del\\s+|[-/ ,])?(\\d{4}|\\d{2}))(?![\\d/]|[.,-]\\d)`, 'g')
function fechasDe(l: string, tope: string) {
  return [...l.matchAll(FECHA)].flatMap((m) => {
    const [a, mes, d] = m[1] ? [m[1], m[2]!, m[3]!] : m[4] ? [m[6]!, m[5]!, m[4]] : [m[9]!, String(MESES.findIndex((x) => x.startsWith(m[8]!.slice(0, 3))) + 1), m[7]!]
    const f = `${a.length === 2 ? `20${a}` : a}-${mes.padStart(2, '0')}-${d.padStart(2, '0')}`
    return esFecha(f) && f >= '2000-01-01' && f <= tope ? [{ f, i: m.index }] : []
  })
}
const DE_VENCER = /venc|pagar antes|fecha limite|fecha de (?:pago|cargo)|due/, OTRAS = /period|desde|hasta|pedido|albaran|entrega|nacim|caduc|lectura|matricul|registro/
function fechas(lineas: string[]) {
  const tope = `${Number(hoy().slice(0, 4)) + 3}-12-31`
  const todas = lineas.flatMap((l, n) => fechasDe(l, tope).map(({ f, i }, k) => {
    // El rótulo está delante, en la misma línea, o en la cabecera de arriba y en el mismo orden
    const cabecera = [...(lineas[n - 1] ?? '').matchAll(/venc\w*|f(?:echa|\.)(?: \w+){0,2}/g)], delante = l.slice(0, i).split(/\d{2,4}/).at(-1)!
    const rotulo = /[a-z]{3}/.test(delante) ? delante : cabecera[k]?.[0] ?? ''
    return { f, n, puntos: DE_VENCER.test(rotulo) ? -9 : OTRAS.test(rotulo) ? -4 : /fecha|date|emisi|expedi/.test(rotulo) ? 5 : 0, vence: DE_VENCER.test(rotulo) }
  }))
  const emision = todas.filter((x) => !x.vence).sort((a, b) => b.puntos - a.puntos || a.n - b.n)[0]
  return { emision, vence: todas.find((x) => x.vence && (!emision || x.f >= emision.f)) }
}

// ─── NIF y nombre ───

const NIF = /(?<![A-Z0-9])(?:ES[-\s]?)?([A-HJNP-SUVW][-.\s]?\d{2}[.\s]?\d{3}[.\s]?\d{2}[-.]?[0-9A-J]|[XYZ][-.\s]?\d{7}[-.\s]?[A-Z]|\d{2}[.\s]?\d{3}[.\s]?\d{3}[-.\s]?[A-Z])(?![A-Z0-9])/g
const EUROPEO = new RegExp(`(?<![A-Z0-9])((?:${[...UNION_EUROPEA].filter((p) => p !== 'ES').map((p) => (p === 'GR' ? 'EL' : p)).join('|')})[\\s.]?(?=(?:[A-Z]?\\d[\\s.]?){7})[A-Z0-9](?:[\\s.]?[A-Z0-9]){7,11})(?![A-Z0-9])`, 'g')
type NifLeido = { nif: string; linea: number; seguro: boolean; pais: string }
function nifsDe(lineas: string[], propio: string | null): NifLeido[] {
  const r: NifLeido[] = []
  lineas.forEach((l, linea) => {
    const M = l.toUpperCase()
    for (const m of M.matchAll(NIF)) {
      const nif = normalizarNif(m[1]!), persona = /^[\dXYZ]/.test(nif), bien = persona ? esNifPersona(nif) : revisarNifContacto(nif, 'empresa') === 'correcto'
      // Si el control no cuadra, solo vale con su rótulo delante: puede ser un número cualquiera
      if (nif !== propio && (bien || /N\.?\s?I\.?\s?F|C\.?\s?I\.?\s?F/.test(M.slice(0, m.index)))) r.push({ nif, linea, seguro: bien, pais: 'ES' })
    }
    const torcido = r.some((x) => x.linea === linea && x.seguro) || !/N\.?\s?I\.?\s?F|C\.?\s?I\.?\s?F/.test(M) ? null : nifTorcido(l)
    if (torcido && torcido !== propio) { r.splice(0, r.length, ...r.filter((x) => x.linea !== linea)); r.push({ nif: torcido, linea, seguro: false, pais: 'ES' }) }
    if (/VAT|UST|TVA|P\.?\s?IVA|NIF|NIPC|BTW|MWST/.test(M)) for (const m of M.matchAll(EUROPEO)) r.push({ nif: m[1]!.replace(/[\s.]/g, ''), linea, seguro: false, pais: m[1]!.startsWith('EL') ? 'GR' : m[1]!.slice(0, 2) })
  })
  return r.filter((x, i) => r.findIndex((y) => y.nif === x.nif) === i).sort((a, b) => Number(b.seguro) - Number(a.seguro) || a.linea - b.linea)
}

/** Letras y cifras que se confunden en una foto. Solo se cambian si así cuadra el dígito de control del NIF. */
const PARECIDAS: Record<string, string> = { '8': 'B', '4': 'A', '6': 'G', '3': 'J', '7': 'Z', '2': 'Z', '5': 'S', '0': 'Q', '1': 'J' }, CIFRAS: Record<string, string> = { O: '0', Q: '0', D: '0', I: '1', L: '1', Z: '2', S: '5', B: '8', G: '6' }
function nifTorcido(l: string) {
  const x = l.toUpperCase().match(/(?:N\.?\s?I\.?\s?F|C\.?\s?I\.?\s?F)\W{0,4}([A-Z0-9][A-Z0-9 .-]{7,12})/)?.[1]?.replace(/[ .-]/g, '').slice(0, 9)
  if (x?.length !== 9) return null
  const medio = (t: string) => [...t].map((c) => CIFRAS[c] ?? c).join('')
  return [medio(x.slice(0, 8)) + (PARECIDAS[x[8]!] ?? x[8]!), x[0]! + medio(x.slice(1)), (PARECIDAS[x[0]!] ?? x[0]!) + medio(x.slice(1))].find((n) => (/^\d/.test(n) ? esNifPersona(n) : /^[A-W]/.test(n) && revisarNifContacto(n, 'empresa') === 'correcto')) ?? null
}

const FORMA = /(?:^|[\s,])(?:S\.?\s?L\.?\s?[UPL]?\.?|S\.?\s?A\.?\s?U?\.?|S\.?\s?C\.?\s?(?:OOP\.?)?|C\.?\s?B\.?|GMBH|LDA\.?|LTD\.?|SARL|S\.?R\.?L\.?|B\.?V\.?)(?=$|[\s,.)])/
function nombreDe(lineas: string[], nif: NifLeido | undefined, empresa: string) {
  const suya = llano(empresa).replace(/[^a-z0-9]/g, '')
  const trozos = lineas.flatMap((l, linea) => l.split(/\s{2,}|\s\|\s/).map((x) => ({ linea, x: x.replace(/^\W+|[\s:|,;-]+$/g, '').replace(/\s*[,.-]?\s*\b(?:N\.?\s?I\.?\s?F|C\.?\s?I\.?\s?F|VAT)\b.*$/i, '').trim() })))
    .filter(({ x }) => x.length <= 80 && (x.match(/\p{L}/gu)?.length ?? 0) >= 4 && !(suya && llano(x).replace(/[^a-z0-9]/g, '').includes(suya)))
  const cerca = (a: { linea: number }) => (nif ? Math.abs(a.linea - nif.linea) : a.linea)
  const conForma = trozos.filter(({ x }) => FORMA.test(x.toUpperCase()) && !/registro mercantil|inscrita|tomo|folio/i.test(x)).sort((a, b) => cerca(a) - cerca(b))[0]
  if (conForma) return conForma.x.replace(/^(?:emisor|proveedor|raz[oó]n social|nombre)\s*:?\s*/i, '')
  const rotulo = /factura|fecha|ticket|tique|n[uú]mero|cliente|tel[eé]?f|www|@|calle|c\/|avda|avenida|plaza|paseo|\d{5}|total|original|copia|p[aá]gina|concepto|importe/i
  const sirve = trozos.filter(({ x }) => !rotulo.test(x) && !/\d{3}/.test(x))
  return (nif && sirve.filter((a) => a.linea <= nif.linea && nif.linea - a.linea <= 3).at(-1)?.x) ?? sirve.find((a) => a.linea < 6)?.x ?? ''
}

// ─── Número ───

const FICHA = String.raw`((?=[A-Z/._-]*\d)[A-Z0-9][A-Z0-9/._-]{0,28})`
const NUMERO = [
  new RegExp(String.raw`(?:N[º°ª.O]*|NUM(?:ERO)?\.?|#)\s*(?:DE\s*)?(?:LA\s*)?(?:FACTURA|FRA\.?|TICKET|TIQUE|DOCUMENTO|OPERACION|INVOICE)(?:\s*SIMPLIFICADA)?\s*[:.]?\s*${FICHA}`, 'g'),
  new RegExp(String.raw`(?:FACTURA|FRA\.?|TICKET|TIQUE|INVOICE|RECHNUNG\w*|SIMPLIFICADA|RECTIFICATIVA|ABONO)\s*(?:N[º°ª.OR]*|NUM(?:ERO)?\.?|NUMBER|#)?\s*[:.]?\s*${FICHA}`, 'g'),
  // En una foto, «Nº» se lee muchas veces N9, N? o No
  new RegExp(String.raw`(?:^|\s)(?:N[º°]|N[O09?*"']?(?=\s*:)|NUM(?:ERO)?\.?|REF\.?)\s*[:.]?\s*${FICHA}`, 'g'),
]
function numeroDe(lineas: string[], nifs: string[]) {
  const M = lineas.map((l) => l.normalize('NFD').replace(/[\u0300-\u0301\u0308]/g, '').toUpperCase())
  const sirve = (x: string) => /\d/.test(x) && !fechasDe(x.toLowerCase(), '2099-12-31').length && !cifrasDe(x).length && !nifs.includes(normalizarNif(x)) && !/^\d{1,2}$|^0+$/.test(x.replace(/\W/g, ''))
  const limpio = (x: string) => x.replace(/[._/-]+$/, '')
  for (const [k, r] of NUMERO.entries()) for (const [n, l] of M.entries()) for (const m of l.matchAll(r)) {
    if (sirve(limpio(m[1]!))) return { x: limpio(m[1]!), linea: n, puntos: 3 - k }
  }
  // Una cabecera con los valores debajo
  const i = M.findIndex((l) => /(?:N[º°.]?|NUM\w*\.?)\s*(?:DE\s*)?(?:FACTURA|FRA|TICKET|DOCUMENTO)|FACTURA\s*(?:N[º°.]|NUM)/.test(l))
  const x = i >= 0 ? (M[i + 1] ?? '').split(/\s+/).map(limpio).find(sirve) : undefined
  return x ? { x, linea: i + 1, puntos: 2 } : null
}

// ─── Todo junto ───

export function leerTexto(entrada: LineaTexto[], e: { nif: string | null; nombre: string }): Leido {
  const utiles = entrada.map((l) => ({ ...l, texto: l.texto.replace(/[\t\u00a0]/g, '  ').trimEnd() })).filter((l) => l.texto.trim()).slice(0, 800)
  const lineas = utiles.map((l) => l.texto), bajas = lineas.map(llano), texto = bajas.join('\n'), dudas = new Set<Duda>()
  const turbia = (n: number | undefined) => n !== undefined && (utiles[n]?.confianza ?? 100) < FIABLE
  const cifras: Cifra[] = lineas.flatMap((l, linea) => cifrasDe(l).map((v) => ({ v, linea })))
  const propio = e.nif && normalizarNif(e.nif), seguido = normalizarNif(lineas.join('|')), conDatos = !!propio && seguido.includes(propio)
  const nifs = nifsDe(lineas, propio), nif = nifs[0]
  const simplificada = /simplificada|\bticket\b|\btique\b|\btiquet\b/.test(texto), clase = simplificada || !/factura|invoice|rechnung|fattura|fatura|abono/.test(texto) ? 'tique' as const : 'factura' as const

  const { mejor, impresos, rotulado, vale, negativo } = cuentas(bajas, cifras)
  const inversion = /inversion del sujeto pasivo|reverse charge|steuerschuldnerschaft|autoliquid/.test(texto), deFuera = !!nif && nif.pais !== 'ES'
  const signo = (x: bigint) => (negativo ? -abs(x) : abs(x))
  let total = 0n, suyas: Leido['lineas'] = [], retencionPct: string | null = null, cuotaRetencion = 0n
  const regimen = inversion && !deFuera ? 'inversion' as const : deFuera && !mejor ? 'intracomunitaria' as const : 'nacional' as const
  if (regimen !== 'nacional') {
    total = signo(rotulado ?? 0n)
    if (total) suyas = [{ base: total, iva: 'iva21', cuota: cuotaDe(total, 21) }]
    dudas.add('regimen')
  } else if (mejor) {
    total = signo(mejor.total)
    suyas = [...mejor.grupos.map((g) => ({ base: signo(g.base), iva: `iva${g.pct}`, cuota: signo(g.cuota) })), ...(mejor.exenta ? [{ base: signo(mejor.exenta), iva: 'exenta20', cuota: 0n }] : [])]
    retencionPct = mejor.retencion?.pct ?? null
    cuotaRetencion = signo(mejor.retencion?.cuota ?? 0n)
    if (!vale(mejor.total)) dudas.add('total')
    if (mejor.exenta || mejor.grupos.some((g) => !impresos.has(g.pct))) dudas.add('lineas')
  } else if (rotulado !== null) {
    total = signo(rotulado)
    const sinIva = /exent[ao]|no sujet[ao]|sin iva/.test(texto) && !PCT.some((p) => impresos.has(p)), [unico, otro] = PCT.filter((p) => impresos.has(p))
    const r = desdeTotal(total, { ivaPct: sinIva ? 0 : unico ?? 21, retencionPct: 0, regimen: 'nacional' })
    suyas = [{ base: r.base, iva: sinIva ? 'exenta20' : `iva${unico ?? 21}`, cuota: r.cuota }]
    // Un solo tipo y el IVA incluido es lo normal en un tique. Lo demás hay que mirarlo
    if (!sinIva && (!unico || otro || clase === 'factura')) dudas.add('lineas')
    if (/irpf|retenci/.test(texto)) dudas.add('retencion')
  }
  if (!total) { dudas.add('total'); dudas.add('lineas') }
  if (cifras.some((c) => abs(c.v) === abs(total) && turbia(c.linea)) && !cifras.some((c) => abs(c.v) === abs(total) && !turbia(c.linea)) && !mejor) dudas.add('total')

  const f = fechas(bajas), n = numeroDe(lineas, [...nifs.map((x) => x.nif), propio ?? ''])
  if (!f.emision || f.emision.puntos < 0 || turbia(f.emision.n) || f.emision.f > hoy()) dudas.add('fecha')
  if (f.vence && turbia(f.vence.n)) dudas.add('vence')
  if (clase === 'factura' ? !n || n.puntos < 2 || turbia(n.linea) : !!n && turbia(n.linea)) dudas.add('numero')
  if (!nif?.seguro || nifs.filter((x) => x.seguro).length > 1 || turbia(nif.linea)) dudas.add('proveedor')
  if (clase === 'factura' && propio && !conDatos) dudas.add('empresa')

  const efectivo = /efectivo|entregado|\bcambio\b|contado/.test(texto), tarjeta = /tarjeta|\bvisa\b|mastercard|contactless|\bbizum\b|datafono|\baid\b/.test(texto)
  const pagado = clase === 'tique' ? (efectivo && !tarjeta ? 'caja' as const : 'banco' as const) : null
  if (pagado && efectivo === tarjeta) dudas.add('pagado')

  const nombre = nombreDe(lineas, nif, e.nombre), cp = nif && lineas.slice(Math.max(0, nif.linea - 5), nif.linea + 6).join('\n').match(/(?<!\d)((?:0[1-9]|[1-4]\d|5[0-2])\d{3})[\s,-]+(\p{Lu}[\p{L}' ]{2,40})/u)
  const proveedor: ProveedorLeido | null = nombre || nif ? { nombre, nif: nif?.nif ?? null, pais: nif?.pais ?? 'ES', ...(cp && nif.pais === 'ES' && !conDatos ? { codigoPostal: cp[1]!, municipio: cp[2]!.trim() } : {}) } : null
  return { clase, regimen, numero: n?.x ?? null, fecha: f.emision?.f ?? null, vence: f.vence?.f ?? null, total, lineas: suyas, retencionPct, cuotaRetencion, conDatos: clase === 'factura' || conDatos, pagado, nifs: nifs.map((x) => x.nif), proveedor, dudas: [...dudas] }
}
