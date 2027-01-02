import { and, eq, isNull, sql } from 'drizzle-orm'
import type { Contexto, Tx } from '@/db/conexion'
import { bloqueos } from '@/db/esquema'
import { ultimoMesAcabado } from '@/modulos/activos/calculo'
import { porAmortizarEn, sinFicha } from '@/modulos/activos/servicio'
import { finMes, hoy, inicioMes } from '@/modulos/dinero/fechas'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conPermiso } from '@/modulos/permisos/servicio'
import { cuotasSinApuntar } from '@/modulos/prestamos/servicio'
import { nombreMes, t } from '@/textos'
import { estaCerrado, SIN_CIERRE, SIN_LIQUIDAR } from './servicio'

export type CuentaRara = { codigo: string; nombre: string; saldo: bigint }
export type Revision = {
  ventas: number; gastos: number; /** Confirmados sin foto ni PDF. */ sinDocumento: number
  raras: CuentaRara[]; /** Saldo de la 555, que tiene que quedar a cero. */ pendientes: bigint
  /** IVA apuntado en la contabilidad menos el de las facturas. */ ivaVentas: bigint; ivaCompras: bigint
  /** Activos con amortización por apuntar, cuotas de préstamo vencidas sin apuntar y compras de bienes sin ficha. */ activos: number; cuotas: number; sinFicha: number
}

/** Cuentas con el saldo del lado contrario al normal: un cliente al que se le debe, un proveedor que debe, un banco en negativo... */
const RARA = sql`((a.cuenta like '430%' or a.cuenta like '57%' or (a.cuenta like '2%' and a.cuenta !~ '^(28|29)')) and sum(a.debe - a.haber) < 0)
  or ((a.cuenta ~ '^(400|410|4751|476|520|523|28)') and sum(a.debe - a.haber) > 0)`

/** Lo que conviene mirar antes de dar un mes por terminado, o todo desde otro día. Avisa, pero no impide cerrarlo. */
export async function revisar(tx: Tx, c: Contexto, mes: string, desde = inicioMes(mes)): Promise<Revision> {
  const hasta = finMes(mes), e = c.empresaId
  const uno = async <T extends Record<string, unknown>>(q: ReturnType<typeof sql>) => (await tx.execute<T>(q)).rows[0]!
  const n = await uno<Record<'ventas' | 'gastos' | 'sinDocumento', number>>(sql`select
    (select count(*)::int from documentos_venta where empresa_id = ${e} and estado = 'borrador' and eliminado_en is null and fecha between ${desde} and ${hasta}) as ventas,
    (select count(*)::int from documentos_compra where empresa_id = ${e} and estado = 'borrador' and eliminado_en is null and fecha between ${desde} and ${hasta}) as gastos,
    (select count(*)::int from documentos_compra d where empresa_id = ${e} and estado = 'confirmado' and clase <> 'desplazamiento' and fecha between ${desde} and ${hasta} and not exists (select 1 from lecturas_ocr l where l.documento_id = d.id)) as "sinDocumento"`)
  const { rows: raras } = await tx.execute<{ codigo: string; nombre: string; saldo: string }>(sql`select a.cuenta as codigo, c.nombre, sum(a.debe - a.haber) as saldo from apuntes a
    join asientos s on s.id = a.asiento_id join cuentas c on c.empresa_id = a.empresa_id and c.codigo = a.cuenta where a.empresa_id = ${e} and s.fecha <= ${hasta} and ${SIN_CIERRE} group by a.cuenta, c.nombre having ${RARA} order by a.cuenta limit 20`)
  const i = await uno<Record<'pendientes' | 'ventas' | 'compras', string>>(sql`select
    coalesce(sum(a.debe - a.haber) filter (where a.cuenta like '555%'), 0) as pendientes,
    coalesce(sum(a.haber - a.debe) filter (where a.cuenta like '477%' and s.fecha >= ${desde} and s.tipo <> 'apertura' and ${SIN_LIQUIDAR}), 0)
      - (select coalesce(sum(cuota_iva + cuota_recargo), 0) from documentos_venta where empresa_id = ${e} and estado = 'emitida' and fecha between ${desde} and ${hasta})
      - (select coalesce(sum(cuota_iva), 0) from documentos_compra where empresa_id = ${e} and estado = 'confirmado' and regimen <> 'nacional' and fecha between ${desde} and ${hasta}) as ventas,
    coalesce(sum(a.debe - a.haber) filter (where a.cuenta like '472%' and s.fecha >= ${desde} and s.tipo <> 'apertura' and ${SIN_LIQUIDAR}), 0)
      - (select coalesce(sum(cuota_iva - no_deducible), 0) from documentos_compra where empresa_id = ${e} and estado = 'confirmado' and fecha between ${desde} and ${hasta}) as compras
    from apuntes a join asientos s on s.id = a.asiento_id where a.empresa_id = ${e} and s.fecha <= ${hasta} and ${SIN_CIERRE}`)
  const mios = { activos: (await porAmortizarEn(tx, e, hasta < hoy() ? hasta : ultimoMesAcabado(hoy()))).length, cuotas: await cuotasSinApuntar(tx, e, hasta < hoy() ? hasta : hoy()), sinFicha: (await sinFicha(tx, e)).filter((x) => x.fecha <= hasta).length }
  return { ...n, ...mios, raras: raras.map((x) => ({ ...x, saldo: BigInt(x.saldo) })), pendientes: BigInt(i.pendientes), ivaVentas: BigInt(i.ventas), ivaCompras: BigInt(i.compras) }
}

/** Desde entonces, en ese mes no se crea, cambia ni anula nada. */
export const cerrarMes = (c: Contexto, mes: string) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  if (inicioMes(mes) >= inicioMes(hoy())) throw new NoSePuede(t('meses.sinTerminar'))
  const r = await tx.insert(bloqueos).values({ empresaId: c.empresaId, mes: inicioMes(mes), cerradoPor: c.usuarioId }).onConflictDoNothing().returning({ id: bloqueos.id })
  if (!r.length) throw new NoSePuede(t('meses.yaCerrado', { mes: nombreMes(mes) }))
})

/** Cierra los meses del año que sigan abiertos, para que nadie deshaga su cierre sin querer. */
export const bloquearAnio = (c: Contexto, anio: number) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  if (!await estaCerrado(tx, c.empresaId, anio)) throw new NoSePuede(t('cierre.sinCerrar', { anio }))
  await tx.insert(bloqueos).values(Array.from({ length: 12 }, (_, i) => ({ empresaId: c.empresaId, mes: `${anio}-${String(i + 1).padStart(2, '0')}-01`, cerradoPor: c.usuarioId }))).onConflictDoNothing()
})

/** Solo un administrador, y siempre con un motivo. */
export const reabrirMes = (c: Contexto, mes: string, motivo: string) => conPermiso(c, 'ajustes', 'cambiar', async (tx) => {
  const r = await tx.update(bloqueos).set({ reabiertoPor: c.usuarioId, reabiertoEn: new Date(), motivo }).where(and(eq(bloqueos.empresaId, c.empresaId), eq(bloqueos.mes, inicioMes(mes)), isNull(bloqueos.reabiertoEn))).returning({ id: bloqueos.id })
  if (!r.length) throw new NoSePuede(t('meses.yaAbierto', { mes: nombreMes(mes) }))
})
