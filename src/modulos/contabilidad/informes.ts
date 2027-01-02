import { sql } from 'drizzle-orm'
import type { Contexto, Tx } from '@/db/conexion'
import { finMes, hoy, inicioMes, sumarMeses } from '@/modulos/dinero/fechas'
import { conPermiso } from '@/modulos/permisos/servicio'
import { revisar, type Revision } from './meses'
import { SIN_CIERRE, SIN_LIQUIDAR, SIN_REGULARIZAR } from './servicio'
import { LINEA_ANTERIORES, LINEA_RESULTADO, lineaBalance, lineaResultado, MODELOS, type Linea } from './modelos'

export type CuentaInforme = { codigo: string; nombre: string; ahora: bigint; antes: bigint }
export type LineaInforme = { id: string; nivel: Linea['nivel']; ahora: bigint; antes: bigint; cuentas: CuentaInforme[] }

export type Saldo = { codigo: string; nombre: string; /** Debe menos Haber. */ saldo: bigint; /** En gastos, ingresos y la 129: lo que es de años anteriores. */ previo: bigint }

/** Saldo de cada cuenta en un día. Gastos e ingresos, separando los del año. */
export async function saldosEn(tx: Tx, empresaId: string, dia: string): Promise<Saldo[]> {
  const anio = Number(dia.slice(0, 4))
  // La 129 es de este año si el asiento la mueve contra gastos e ingresos. Si no, es el resultado de otro año que nadie ha repartido
  const suyo = sql`case when left(a.cuenta, 1) in ('6', '7') then s.ejercicio = ${anio} when a.cuenta like '129%' then s.ejercicio = ${anio} and s.tipo <> 'apertura' and exists (select 1 from apuntes r where r.asiento_id = s.id and left(r.cuenta, 1) in ('6', '7')) else true end`
  const { rows } = await tx.execute<Record<'codigo' | 'nombre' | 'saldo' | 'previo', string>>(sql`select a.cuenta as codigo, c.nombre,
    coalesce(sum(a.debe - a.haber) filter (where ${suyo}), 0) as saldo,
    coalesce(sum(a.debe - a.haber) filter (where not ${suyo}), 0) as previo
    from apuntes a join asientos s on s.id = a.asiento_id join cuentas c on c.empresa_id = a.empresa_id and c.codigo = a.cuenta
    where a.empresa_id = ${empresaId} and s.fecha <= ${dia} and ${SIN_CIERRE} group by a.cuenta, c.nombre order by a.cuenta`)
  return rows.map((r) => ({ ...r, saldo: BigInt(r.saldo), previo: BigInt(r.previo) }))
}

type Parte = { linea: string; codigo: string; nombre: string; importe: bigint }
/** Suma cada cuenta en su línea y las líneas en sus bloques. Las que están a cero en los dos años no salen, salvo los grandes bloques. */
function montar(lineas: Linea[], ahora: Parte[], antes: Parte[]): LineaInforme[] {
  const suyas = new Map<string, Map<string, CuentaInforme>>()
  for (const [partes, campo] of [[ahora, 'ahora'], [antes, 'antes']] as const) for (const p of partes) {
    if (!p.importe) continue
    const m = suyas.get(p.linea) ?? new Map<string, CuentaInforme>(); suyas.set(p.linea, m)
    const x = m.get(p.codigo) ?? { codigo: p.codigo, nombre: p.nombre, ahora: 0n, antes: 0n }; m.set(p.codigo, x)
    x[campo] += p.importe
  }
  const de = new Map(lineas.map((l) => [l.id, l])), total = (id: string, campo: 'ahora' | 'antes'): bigint => (de.get(id)!.suma ?? []).reduce((s, x) => s + total(x, campo), [...(suyas.get(id)?.values() ?? [])].reduce((s, x) => s + x[campo], 0n))
  return lineas.map((l) => ({ id: l.id, nivel: l.nivel, ahora: total(l.id, 'ahora'), antes: total(l.id, 'antes'), cuentas: [...(suyas.get(l.id)?.values() ?? [])].sort((a, b) => a.codigo.localeCompare(b.codigo)) }))
    .filter((l) => l.nivel < 2 || l.ahora || l.antes)
}

function partesBalance(saldos: Saldo[]) {
  const r = { activo: [] as Parte[], pasivo: [] as Parte[] }
  let resultado = 0n, anteriores = 0n
  for (const x of saldos) {
    if (/^[67]/.test(x.codigo)) { resultado -= x.saldo; anteriores -= x.previo; continue }
    if (x.codigo.startsWith('129')) {
      for (const [linea, v] of [[LINEA_RESULTADO, x.saldo], [LINEA_ANTERIORES, x.previo]] as const) r.pasivo.push({ linea, codigo: x.codigo, nombre: x.nombre, importe: -v })
      continue
    }
    const l = lineaBalance(x.codigo, x.saldo)
    if (!l) throw new Error(`La cuenta ${x.codigo} no tiene sitio en el balance`)
    r[l.lado].push({ linea: l.id, codigo: x.codigo, nombre: x.nombre, importe: l.lado === 'activo' ? x.saldo : -x.saldo })
  }
  // Mientras no se cierra el año, sus gastos e ingresos están en los grupos 6 y 7
  r.pasivo.push({ linea: LINEA_RESULTADO, codigo: '', nombre: '', importe: resultado }, { linea: LINEA_ANTERIORES, codigo: '', nombre: '', importe: anteriores })
  return r
}

/** Balance de un día, al lado del cierre del año anterior. */
export const balance = (c: Contexto, dia: string) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const antes = `${Number(dia.slice(0, 4)) - 1}-12-31`, a = partesBalance(await saldosEn(tx, c.empresaId, dia)), b = partesBalance(await saldosEn(tx, c.empresaId, antes))
  return { dia, antes, activo: montar(MODELOS.activo, a.activo, b.activo), pasivo: montar(MODELOS.pasivo, a.pasivo, b.pasivo) }
})

async function partesResultado(tx: Tx, empresaId: string, desde: string, hasta: string): Promise<Parte[]> {
  const { rows } = await tx.execute<Record<'codigo' | 'nombre' | 'importe', string>>(sql`select a.cuenta as codigo, c.nombre, sum(a.haber - a.debe) as importe
    from apuntes a join asientos s on s.id = a.asiento_id join cuentas c on c.empresa_id = a.empresa_id and c.codigo = a.cuenta
    where a.empresa_id = ${empresaId} and left(a.cuenta, 1) in ('6', '7') and ${SIN_REGULARIZAR} and s.fecha between ${desde} and ${hasta} group by a.cuenta, c.nombre order by a.cuenta`)
  return rows.map((r) => {
    const linea = lineaResultado(r.codigo)
    if (!linea) throw new Error(`La cuenta ${r.codigo} no tiene sitio en la cuenta de pérdidas y ganancias`)
    return { linea, codigo: r.codigo, nombre: r.nombre, importe: BigInt(r.importe) }
  })
}

/** Pérdidas y ganancias desde enero, al lado de los mismos meses del año anterior. */
export const resultado = (c: Contexto, hasta: string) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const desde = `${hasta.slice(0, 4)}-01-01`, antes = sumarMeses(hasta, -12), finAntes = hasta === finMes(hasta) ? finMes(antes) : antes
  return { desde, hasta, desdeAntes: sumarMeses(desde, -12), hastaAntes: finAntes, lineas: montar(MODELOS.resultado, await partesResultado(tx, c.empresaId, desde, hasta), await partesResultado(tx, c.empresaId, sumarMeses(desde, -12), finAntes)) }
})

export type FilaSumas = { codigo: string; nombre: string; debe: bigint; haber: bigint; saldo: bigint }
/** Balance de comprobación: lo que suma cada cuenta en esas fechas y el saldo con el que acaba, antes de pasar los gastos y los ingresos del año a resultados. */
export const sumasSaldos = (c: Contexto, desde: string, hasta: string) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const { rows } = await tx.execute<Record<'codigo' | 'nombre' | 'debe' | 'haber' | 'saldo', string>>(sql`select a.cuenta as codigo, c.nombre, coalesce(sum(a.debe) filter (where s.fecha >= ${desde}), 0) as debe, coalesce(sum(a.haber) filter (where s.fecha >= ${desde}), 0) as haber, sum(a.debe - a.haber) as saldo
    from apuntes a join asientos s on s.id = a.asiento_id join cuentas c on c.empresa_id = a.empresa_id and c.codigo = a.cuenta
    where a.empresa_id = ${c.empresaId} and s.fecha <= ${hasta} and ${SIN_CIERRE} and not (s.tipo = 'regularizacion' and s.ejercicio = ${Number(hasta.slice(0, 4))}) group by a.cuenta, c.nombre order by a.cuenta`)
  return rows.map((r): FilaSumas => ({ codigo: r.codigo, nombre: r.nombre, debe: BigInt(r.debe), haber: BigInt(r.haber), saldo: BigInt(r.saldo) })).filter((r) => r.debe || r.haber || r.saldo)
})

export type ResumenMes = { mes: string; ingresos: bigint; gastos: bigint; /** De más a menos. */ enQue: { raiz: string; nombre: string; importe: bigint }[]; /** Desde el principio del trimestre: negativo es a favor de la empresa. */ iva: bigint; desdeIva: string; hay: boolean; cerrado: { por: string; en: Date } | null; terminado: boolean; revision: Revision; /** Estado de cada mes del año. */ meses: { mes: string; cerrado: boolean; hay: boolean }[] }

/** Sin mes, el último con movimientos. */
export const resumenMes = (c: Contexto, pedido?: string) => conPermiso(c, 'contabilidad', 'ver', async (tx): Promise<ResumenMes> => {
  const e = c.empresaId, actual = inicioMes(hoy())
  const { rows: [u] } = await tx.execute<{ mes: string | null }>(sql`select date_trunc('month', max(fecha)::timestamp)::date as mes from asientos s where empresa_id = ${e} and fecha <= ${finMes(actual)} and ${SIN_CIERRE}`)
  const mes = pedido ? inicioMes(pedido) : u?.mes ?? actual, hasta = finMes(mes), anio = mes.slice(0, 4)
  const trimestre = `${anio}-${String(Math.floor((Number(mes.slice(5, 7)) - 1) / 3) * 3 + 1).padStart(2, '0')}-01`
  const { rows } = await tx.execute<{ raiz: string; nombre: string | null; importe: string }>(sql`select x.raiz, x.importe, coalesce((select k.nombre from cuentas k where k.empresa_id = ${e} and k.codigo = x.unica), (select p.nombre from plan_cuentas p join empresas m on m.plan = p.plan where m.id = ${e} and p.codigo = x.raiz)) as nombre from (
    select left(a.cuenta, 3) as raiz, case when min(a.cuenta) = max(a.cuenta) then min(a.cuenta) end as unica, sum(a.haber - a.debe) as importe from apuntes a join asientos s on s.id = a.asiento_id where a.empresa_id = ${e} and left(a.cuenta, 1) in ('6', '7') and s.tipo not in ('apertura', 'regularizacion', 'cambio_modo') and s.fecha between ${mes} and ${hasta} group by 1) x`)
  const { rows: [i] } = await tx.execute<{ iva: string }>(sql`select coalesce(sum(a.haber - a.debe), 0) as iva from apuntes a join asientos s on s.id = a.asiento_id where a.empresa_id = ${e} and left(a.cuenta, 3) in ('472', '477') and ${SIN_LIQUIDAR} and s.fecha between ${trimestre} and ${hasta}`)
  const { rows: meses } = await tx.execute<{ mes: string; cerrado: boolean; hay: boolean; por: string | null; en: string | null }>(sql`select m::date as mes, b.id is not null as cerrado, u.nombre as por, b.cerrado_en as en, exists (select 1 from asientos s where s.empresa_id = ${e} and s.fecha >= m::date and s.fecha < (m + interval '1 month')::date and ${SIN_CIERRE}) as hay
    from generate_series(${`${anio}-01-01`}::timestamp, ${`${anio}-12-01`}::timestamp, '1 month') m left join bloqueos b on b.empresa_id = ${e} and b.mes = m::date and b.reabierto_en is null left join usuarios u on u.id = b.cerrado_por order by m`)
  const valores = rows.map((r) => ({ raiz: r.raiz, nombre: r.nombre ?? r.raiz, importe: BigInt(r.importe) })), este = meses.find((m) => m.mes === mes)!
  const suma = (g: string) => valores.filter((x) => x.raiz[0] === g).reduce((s, x) => s + x.importe, 0n)
  return {
    mes, ingresos: suma('7'), gastos: -suma('6'), iva: BigInt(i!.iva), desdeIva: trimestre, hay: este.hay, terminado: mes < actual, cerrado: este.cerrado ? { por: este.por ?? '', en: new Date(este.en!) } : null,
    enQue: valores.filter((x) => x.raiz[0] === '6' && x.importe).map((x) => ({ ...x, importe: -x.importe })).sort((a, b) => (b.importe > a.importe ? 1 : b.importe < a.importe ? -1 : 0)),
    revision: await revisar(tx, c, mes), meses: meses.map(({ mes: m, cerrado, hay }) => ({ mes: m, cerrado, hay })),
  }
})
