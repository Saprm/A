import { aCentimos, leerNumero } from '@/modulos/dinero/calculo'
import { subcuenta } from './calculo'

export type FilaSaldo = { cuenta: string; nombre: string; debe: bigint; haber: bigint }
export type Pegado = { filas: FilaSaldo[]; /** Líneas con una cuenta que no se ha podido colocar. */ malas: string[] }

/** Pasa un número de cuenta de otra longitud a la de la empresa: «430.1», «4300000001» o «572». */
export function ajustarCuenta(texto: string, longitud: number, oficiales: ReadonlySet<string>): string | null {
  const punto = texto.match(/^(\d{3,})\.(\d+)$/)
  if (punto && punto[1]!.length + punto[2]!.length <= longitud) return subcuenta(punto[1]!, longitud, Number(punto[2]))
  const c = texto.replace(/\D/g, ''), raiz = [5, 4, 3].map((n) => c.slice(0, n)).find((x) => oficiales.has(x))
  if (c.length < 3 || !raiz) return null
  if (c.length === longitud) return c
  // «5720000000» es la 572 sin más; en «4300001000» los ceros del final son de la subcuenta
  const sola = c.replace(/0+$/, '').padEnd(3, '0')
  if (oficiales.has(sola) && sola.length <= longitud) return subcuenta(sola, longitud)
  if (c.length < longitud) return oficiales.has(c) ? subcuenta(c, longitud) : c.slice(0, 3) + c.slice(3).padStart(longitud - 3, '0')
  const resto = c.slice(3).replace(/^0+/, '')
  return resto.length <= longitud - 3 ? c.slice(0, 3) + resto.padStart(longitud - 3, '0') : null
}

const numeroDe = (x: string) => { const v = x.trim(), m = v.match(/^(.*?)\s*([DH])\.?$/i), n = leerNumero(m ? m[1]! : v); return v && n ? { v: aCentimos(n), lado: m?.[2]?.toUpperCase() } : null }

/**
 * Saldos pegados desde Excel, desde un archivo CSV o desde el balance de la asesoría: una cuenta por línea, con su nombre y
 * el Debe y el Haber, o un solo saldo (negativo si se debe). De un balance de sumas y saldos se toman los saldos.
 */
export function leerSaldos(texto: string, longitud: number, oficiales: ReadonlySet<string>): Pegado {
  const malas: string[] = [], leidas: (FilaSaldo & { original: string })[] = []
  for (const linea of texto.split(/\r?\n/)) {
    const separador = linea.includes('\t') ? '\t' : linea.includes(';') ? ';' : /\s{2,}/
    let celdas = linea.split(separador).map((x) => x.trim().replace(/^"(.*)"$/, '$1').trim())
    // «572 Bancos   1.000,00»: el número y el nombre vienen juntos
    const junta = celdas.findIndex((x) => /^\d{3,12}[\s-]+\D/.test(x))
    if (junta >= 0 && !celdas.slice(0, junta).some((x) => /^\d/.test(x))) { const m = celdas[junta]!.match(/^(\d+)[\s-]+(.*)$/)!; celdas = [m[1]!, m[2]!, ...celdas.slice(junta + 1)] }
    const i = celdas.findIndex((x) => /^\d{3,12}$|^\d{3,}\.\d{1,2}$/.test(x))
    // Delante de la cuenta no va nada: «Total 500» no es la cuenta 500
    if (i < 0 || celdas.slice(0, i).some(Boolean)) continue
    const resto = celdas.slice(i + 1), nombre = resto.find((x) => x && !numeroDe(x)) ?? '', numeros = (nombre ? resto.slice(resto.indexOf(nombre) + 1) : resto).map((x) => (x ? numeroDe(x) : { v: 0n, lado: undefined }))
    if (!numeros.length || numeros.some((x) => !x)) { if (numeros.length) malas.push(linea.trim()); continue }
    const n = numeros as { v: bigint; lado?: string }[], [a, b] = n.length >= 4 ? n.slice(-2) : n
    const neto = n.length === 1 ? (a!.lado === 'H' ? -a!.v : a!.v) : a!.v - b!.v, cuenta = ajustarCuenta(celdas[i]!, longitud, oficiales)
    if (!neto) continue
    if (!cuenta) { malas.push(linea.trim()); continue }
    leidas.push({ cuenta, nombre, debe: neto > 0n ? neto : 0n, haber: neto < 0n ? -neto : 0n, original: celdas[i]!.replace(/\D/g, '') })
  }
  // Los balances traen también los totales de cada grupo: «430» es la suma de «43000001» y las demás
  const sueltas = leidas.filter((x) => !leidas.some((y) => y.original !== x.original && y.original.startsWith(x.original) && y.original.length > x.original.length)), filas = new Map<string, FilaSaldo>()
  for (const x of sueltas) {
    const neto = (filas.get(x.cuenta)?.debe ?? 0n) - (filas.get(x.cuenta)?.haber ?? 0n) + x.debe - x.haber
    filas.set(x.cuenta, { cuenta: x.cuenta, nombre: filas.get(x.cuenta)?.nombre || x.nombre, debe: neto > 0n ? neto : 0n, haber: neto < 0n ? -neto : 0n })
  }
  return { filas: [...filas.values()].filter((x) => x.debe || x.haber).sort((a, b) => a.cuenta.localeCompare(b.cuenta)), malas }
}
