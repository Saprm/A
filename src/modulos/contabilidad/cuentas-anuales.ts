import { and, eq, sql } from 'drizzle-orm'
import type { Contexto, Tx } from '@/db/conexion'
import { ejercicios, empresas } from '@/db/esquema'
import { D, euros, leerNumero, sumar } from '@/modulos/dinero/calculo'
import { esFecha } from '@/modulos/dinero/fechas'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conPermiso } from '@/modulos/permisos/servicio'
import { t, type ClaveTexto } from '@/textos'
import { guardarAnio } from './cierre'
import { balance, resultado, saldosEn, type LineaInforme, type Saldo } from './informes'
import { apartadosDe, CAMPOS, ejemplo, minimoLegal, repartoPropuesto, type BaseReparto, type CampoMemoria, type Reparto } from './memoria'
import { estaCerrado, EN_PIE, SIN_CIERRE } from './servicio'

export type FilaTabla = { nombre: string; importes: bigint[]; fuerte?: boolean }
export type Tabla = { cabecera: string[]; filas: FilaTabla[]; nota?: string }

const empieza = (...raices: string[]) => (x: { codigo: string }) => raices.some((r) => x.codigo.startsWith(r)), total = (lista: Saldo[]) => sumar(lista.map((x) => x.saldo + x.previo))

/** Entradas y salidas de un epígrafe. Lo que se ha corregido no cuenta dos veces: las salidas son lo que falta para llegar al saldo final. */
async function movimientos(tx: Tx, empresaId: string, anio: number, antes: Saldo[], despues: Saldo[], grupos: { nombre: string; raices: string[]; signo: 1n | -1n }[]): Promise<FilaTabla[]> {
  const { rows } = await tx.execute<{ cuenta: string; tipo: string; debe: string; haber: string }>(sql`select a.cuenta, s.tipo, sum(a.debe) as debe, sum(a.haber) as haber from apuntes a join asientos s on s.id = a.asiento_id
    where a.empresa_id = ${empresaId} and s.ejercicio = ${anio} and ${SIN_CIERRE} and ${EN_PIE} and left(a.cuenta, 1) = '2' group by 1, 2`)
  return grupos.flatMap(({ nombre, raices, signo }) => {
    const suyos = rows.filter((x) => raices.some((r) => x.cuenta.startsWith(r))), de = (lista: typeof rows) => sumar(lista.map((x) => BigInt(signo > 0n ? x.debe : x.haber)))
    const iniciales = suyos.filter((x) => x.tipo === 'apertura'), inicial = signo * total(antes.filter(empieza(...raices))) + sumar(iniciales.map((x) => signo * (BigInt(x.debe) - BigInt(x.haber))))
    const final = signo * total(despues.filter(empieza(...raices)))
    let entradas = de(suyos.filter((x) => x.tipo !== 'apertura'))
    if (inicial + entradas < final) entradas = final - inicial
    return inicial || entradas || final ? [{ nombre, importes: [inicial, entradas, inicial + entradas - final, final] }] : []
  })
}
const INMOVILIZADO = [['20', 'intangible', '280', '290'], ['21 23', 'material', '281', '291'], ['22', 'inmobiliarias', '282', '292']].flatMap(([coste, k, amortizacion, deterioro]) => [
  { nombre: t(`memoria.t_${k}` as ClaveTexto), raices: coste!.split(' '), signo: 1n as const }, { nombre: t(`memoria.t_${k}_a` as ClaveTexto), raices: [amortizacion!], signo: -1n as const }, { nombre: t(`memoria.t_${k}_d` as ClaveTexto), raices: [deterioro!], signo: -1n as const },
])
const FINANCIEROS = [{ nombre: t('memoria.t_financieros'), raices: ['24', '25', '26'], signo: 1n as const }, { nombre: t('memoria.t_financieros_d'), raices: ['293', '294', '295', '296', '297', '298'], signo: -1n as const }]

/** Lo que vence en cada uno de los cinco años siguientes y después, según los cuadros de los préstamos. */
async function vencimientos(tx: Tx, empresaId: string, anio: number, despues: Saldo[]): Promise<Tabla> {
  const dia = `${anio}-12-31`, { rows } = await tx.execute<{ anio: number; capital: string }>(sql`select extract(year from q.fecha)::int as anio, sum(q.capital) as capital from cuotas q join prestamos p on p.id = q.prestamo_id left join asientos s on s.id = q.asiento_id
    where q.empresa_id = ${empresaId} and p.eliminado_en is null and p.fecha <= ${dia} and (s.id is null or s.fecha > ${dia}) group by 1`)
  const { rows: polizas } = await tx.execute<{ anio: number; cuenta: string }>(sql`select extract(year from vence)::int as anio, cuenta_corto as cuenta from prestamos where empresa_id = ${empresaId} and eliminado_en is null and clase = 'poliza' and fecha <= ${dia}`)
  const importes = [0n, 0n, 0n, 0n, 0n, 0n], sumarEn = (a: number, v: bigint) => { importes[Math.min(Math.max(a - anio - 1, 0), 5)]! += v }
  for (const x of rows) sumarEn(x.anio, BigInt(x.capital))
  for (const x of polizas) sumarEn(x.anio, -total(despues.filter((y) => y.codigo === x.cuenta)))
  const prestado = sumar(importes), deudas = -total(despues.filter(empieza('16', '17', '18', '50', '51', '52', '551', '555')).filter((x) => x.saldo + x.previo < 0n)), otras = deudas - prestado
  return {
    cabecera: [1, 2, 3, 4, 5].map((n) => String(anio + n)).concat(t('memoria.despues'), t('contabilidad.total')),
    filas: prestado ? [{ nombre: t('memoria.t_prestamos'), importes: [...importes, prestado] }] : [], ...(otras > 0n ? { nota: t('memoria.otrasDeudas', { importe: euros(otras) }) } : {}),
  }
}

/** Saldo medio de proveedores y acreedores entre compras y servicios, por 365 (artículo 5.5 de la Resolución del ICAC de 29 de enero de 2016). */
function diasDePago(antes: Saldo[], despues: Saldo[], compras: bigint) {
  const debido = (lista: Saldo[]) => -total(lista.filter(empieza('400', '401', '403', '410', '411')))
  return compras > 0n ? new D(String(debido(antes) + debido(despues))).div(2).times(365).div(String(compras)).toDecimalPlaces(0).toNumber() : null
}

export const mostrarDias = (n: number | null) => (n === null ? '' : t(n === 1 ? 'memoria.unDia' : 'memoria.dias', { n }))

/** Las cuentas anuales de un año: lo que sale de la contabilidad y lo que ha escrito la persona. */
export async function datosCuentas(c: Contexto, anio: number) {
  const dia = `${anio}-12-31`, [b, r] = [await balance(c, dia), await resultado(c, dia)]
  return conPermiso(c, 'contabilidad', 'ver', async (tx) => {
    const [e] = await tx.select().from(empresas).where(eq(empresas.id, c.empresaId)), [suyo] = await tx.select().from(ejercicios).where(and(eq(ejercicios.empresaId, c.empresaId), eq(ejercicios.anio, anio)))
    const despues = await saldosEn(tx, c.empresaId, dia), antes = await saldosEn(tx, c.empresaId, `${anio - 1}-12-31`), linea = (l: LineaInforme[], id: string) => l.find((x) => x.id === id), sociedad = e!.tipo !== 'autonomo'
    const compras = (l: LineaInforme[], k: 'ahora' | 'antes') => -sumar(l.flatMap((x) => x.cuentas).filter(empieza('60', '62')).map((x) => x[k])), anteriores = await saldosEn(tx, c.empresaId, `${anio - 2}-12-31`)
    const escrito = suyo?.memoria ?? {}, impuesto = suyo?.impuesto ?? null, cuentas = despues.filter((x) => x.saldo || x.previo).map((x) => x.codigo), tenido = r.lineas.flatMap((x) => x.cuentas).filter((x) => x.ahora).map((x) => x.codigo)
    const tablas: Partial<Record<string, Tabla>> = {
      inmovilizado: { cabecera: [t('memoria.inicial'), t('memoria.entradas'), t('memoria.salidas'), t('memoria.final')], filas: await movimientos(tx, c.empresaId, anio, antes, despues, INMOVILIZADO) },
      financieros: { cabecera: [t('memoria.inicial'), t('memoria.entradas'), t('memoria.salidas'), t('memoria.final')], filas: await movimientos(tx, c.empresaId, anio, antes, despues, FINANCIEROS) },
      vencimientos: await vencimientos(tx, c.empresaId, anio, despues),
      propios: { cabecera: [t('memoria.inicial'), t('memoria.variacion'), t('memoria.final')], filas: b.pasivo.filter((x) => /^pn1./.test(x.id) || x.id === 'pn1').sort((x, y) => Number(x.id === 'pn1') - Number(y.id === 'pn1')).map((x) => ({ nombre: x.id === 'pn1' ? t('contabilidad.total') : t(`modelos.${x.id}` as ClaveTexto), importes: [x.antes, x.ahora - x.antes, x.ahora], fuerte: x.id === 'pn1' })) },
      impuesto: { cabecera: [String(anio)], filas: impuesto ? ([['impuestoAntes', impuesto.antes], ['impuestoAjustesCorto', impuesto.ajustes], ['impuestoBasesCorto', String(-BigInt(impuesto.bases))], ['impuestoBase', impuesto.base], ['impuestoDeducciones', String(-BigInt(impuesto.deducciones))], ['impuestoCuota', impuesto.cuota]] as const).map(([k, v]) => ({ nombre: t(k === 'impuestoAjustesCorto' ? 'memoria.ajustes' : k === 'impuestoBasesCorto' ? 'memoria.bases' : `cierre.${k}`), importes: [BigInt(v)], fuerte: k === 'impuestoCuota' })).filter((x) => x.fuerte || x.importes[0]) : [], ...(impuesto ? {} : { nota: t('memoria.sinImpuesto') }) },
    }
    const pago = { ahora: diasDePago(antes, despues, compras(r.lineas, 'ahora')), antes: diasDePago(anteriores, antes, compras(r.lineas, 'antes')) }
    const base: BaseReparto = { resultado: linea(r.lineas, 'resultado')!.ahora, capital: -total(despues.filter(empieza('100', '101'))), reservaLegal: -total(despues.filter(empieza('112'))), perdidasAnteriores: total(despues.filter(empieza('121'))) }
    const importeDe = (k: string) => { const n = leerNumero(escrito[k] ?? ''); return n ? BigInt(n.times(100).toFixed(0)) : 0n }, propuesto = repartoPropuesto(base), minimo = minimoLegal(base)
    const r1 = { legal: importeDe('r_legal'), perdidas: importeDe('r_perdidas'), dividendos: importeDe('r_dividendos') }, resto = base.resultado - r1.legal - r1.perdidas - r1.dividendos
    // Si el resultado ha cambiado y lo escrito ya no cabe, se vuelve a proponer
    const reparto: Reparto = 'r_legal' in escrito && resto >= 0n && r1.legal >= minimo ? { ...r1, voluntarias: resto } : propuesto
    const apartados = apartadosDe(e!.tipo).map((a) => ({ ...a, tabla: a.tabla && a.tabla !== 'pagoProveedores' ? tablas[a.tabla] : undefined, pago: a.tabla === 'pagoProveedores' ? pago : undefined, campos: a.campos.map((k) => { const cual = ejemplo(k, [...cuentas, ...tenido]); return { clave: k, valor: escrito[k] ?? '', ejemplo: cual && t(`memoria.${cual === 'si' ? 's' : 'no'}_${k}` as ClaveTexto) } }) }))
    return {
      empresa: { tipo: e!.tipo, plan: e!.plan, razonSocial: e!.razonSocial, nif: e!.nif, direccion: e!.direccion, codigoPostal: e!.codigoPostal, municipio: e!.municipio, provincia: e!.provincia, color: e!.colorFactura }, sociedad, anio,
      balance: b, resultado: r, apartados, faltan: apartados.flatMap((a) => a.campos).filter((x) => !x.valor.trim()).length, campos: apartados.flatMap((a) => a.campos).length,
      base, minimo, reparto: sociedad ? reparto : null, patrimonio: linea(b.pasivo, 'pn')!.ahora, cerrado: await estaCerrado(tx, c.empresaId, anio),
    }
  })
}
export type DatosCuentas = Awaited<ReturnType<typeof datosCuentas>>

const leidos = async (tx: Tx, c: Contexto, anio: number) => {
  await tx.select({ id: empresas.id }).from(empresas).where(eq(empresas.id, c.empresaId)).for('update')
  return (await tx.select({ memoria: ejercicios.memoria }).from(ejercicios).where(and(eq(ejercicios.empresaId, c.empresaId), eq(ejercicios.anio, anio))))[0]?.memoria ?? {}
}

/** Guarda los textos de un apartado. Los demás no se tocan. */
export const guardarMemoria = (c: Contexto, anio: number, textos: Partial<Record<CampoMemoria, string>>) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const limpios: Record<string, string> = {}
  for (const [k, v] of Object.entries(textos)) {
    if (!(CAMPOS as readonly string[]).includes(k)) continue
    const x = v.replace(/\r\n?/g, '\n').trim()
    if (x.length > 5000) throw new NoSePuede(t('errores.largo', { max: 5000 }), k)
    if (k === 'firma_fecha' && x && (!esFecha(x) || x <= `${anio}-12-31`)) throw new NoSePuede(t('memoria.fechaFirma', { anio }), k)
    if (k === 'o_empleados' && x && !(leerNumero(x)?.gte(0))) throw new NoSePuede(t('errores.numero'), k)
    limpios[k] = x
  }
  await guardarAnio(tx, c, anio, { memoria: { ...await leidos(tx, c, anio), ...limpios } })
})

/** Qué se propone a los socios hacer con el beneficio. */
export async function guardarReparto(c: Contexto, anio: number, d: Omit<Reparto, 'voluntarias'>) {
  const x = await datosCuentas(c, anio)
  if (!x.sociedad || x.base.resultado <= 0n) throw new NoSePuede(t('memoria.sinBeneficio'))
  if (d.legal < x.minimo) throw new NoSePuede(t('memoria.legalMinima', { importe: euros(x.minimo) }), 'legal')
  if (d.perdidas > x.base.perdidasAnteriores) throw new NoSePuede(t('memoria.perdidasMaximo', { importe: euros(x.base.perdidasAnteriores) }), 'perdidas')
  if (d.legal + d.perdidas + d.dividendos > x.base.resultado) throw new NoSePuede(t('memoria.repartoDeMas', { importe: euros(x.base.resultado) }), 'dividendos')
  if (d.dividendos && x.patrimonio - d.dividendos < x.base.capital) throw new NoSePuede(t('memoria.dividendosCapital'), 'dividendos')
  const texto = (v: bigint) => new D(String(v)).div(100).toFixed(2).replace('.', ',')
  await conPermiso(c, 'contabilidad', 'cambiar', async (tx) => guardarAnio(tx, c, anio, { memoria: { ...await leidos(tx, c, anio), r_legal: texto(d.legal), r_perdidas: texto(d.perdidas), r_dividendos: texto(d.dividendos) } }))
}
