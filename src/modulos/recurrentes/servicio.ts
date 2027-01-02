import { and, asc, desc, eq, isNull, lte, sql } from 'drizzle-orm'
import type { Contexto } from '@/db/conexion'
import { documentosCompra, gastosRecurrentes, lineasCompra } from '@/db/esquema'
import { bloquear, escribirGasto } from '@/modulos/compras/servicio'
import { CLASES_PAPEL } from '@/modulos/compras/tipos'
import { diasEntre, hoy, sumarDias } from '@/modulos/dinero/fechas'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conPermiso } from '@/modulos/permisos/servicio'
import { cuotaDesde } from '@/modulos/previos/tipos'
import { t } from '@/textos'
import type { DatosRecurrente } from './esquema'

/** Repite un gasto ya confirmado. El original no cambia. */
export const repetirGasto = (c: Contexto, gastoId: string, x: DatosRecurrente) => conPermiso(c, 'gastos', 'cambiar', async (tx) => {
  const d = await bloquear(tx, c, gastoId, false)
  if (d.estado !== 'confirmado' || d.clase === 'desplazamiento' || d.total < 0n) throw new NoSePuede(t('recurrentes.soloConfirmados'))
  if (x.proxima <= d.fecha) throw new NoSePuede(t('recurrentes.antes'), 'proxima')
  if (x.hasta && x.hasta < x.proxima) throw new NoSePuede(t('recurrentes.hastaAntes'), 'hasta')
  const [vivo] = await tx.select({ id: gastosRecurrentes.id }).from(gastosRecurrentes).where(and(eq(gastosRecurrentes.empresaId, c.empresaId), isNull(gastosRecurrentes.eliminadoEn), sql`(${gastosRecurrentes.modeloId} = ${gastoId} or ${gastosRecurrentes.id} = ${d.recurrenteId})`)).limit(1)
  if (vivo) throw new NoSePuede(t('recurrentes.yaSeRepite'))
  return (await tx.insert(gastosRecurrentes).values({ empresaId: c.empresaId, modeloId: gastoId, cadaMeses: x.cadaMeses, inicio: x.proxima, proxima: x.proxima, hasta: x.hasta, creadoPor: c.usuarioId }).returning({ id: gastosRecurrentes.id }))[0]!.id
})

const suyo = async (tx: Parameters<Parameters<typeof conPermiso>[3]>[0], c: Contexto, id: string) => {
  const [r] = await tx.select().from(gastosRecurrentes).where(and(eq(gastosRecurrentes.empresaId, c.empresaId), eq(gastosRecurrentes.id, id), isNull(gastosRecurrentes.eliminadoEn))).for('update')
  if (!r) throw new NoSePuede(t('recurrentes.noExiste'))
  return r
}

/** Al reanudar no se recuperan los que tocaban mientras estaba parado. */
export const pausarRecurrente = (c: Contexto, id: string, pausado: boolean) => conPermiso(c, 'gastos', 'cambiar', async (tx) => {
  const r = await suyo(tx, c, id), dia = hoy()
  const sigue = pausado || !r.proxima || r.proxima >= dia ? r.proxima : cuotaDesde(r.inicio, r.cadaMeses, dia)
  await tx.update(gastosRecurrentes).set({ pausado, proxima: sigue && r.hasta && sigue > r.hasta ? null : sigue, actualizadoEn: new Date() }).where(eq(gastosRecurrentes.id, id))
})

/** Los gastos ya preparados se quedan. */
export const quitarRecurrente = (c: Contexto, id: string) => conPermiso(c, 'gastos', 'cambiar', async (tx) => {
  await suyo(tx, c, id)
  await tx.update(gastosRecurrentes).set({ eliminadoEn: new Date(), actualizadoEn: new Date() }).where(eq(gastosRecurrentes.id, id))
})

export type Recurrente = { id: string; cadaMeses: number; proxima: string | null; hasta: string | null; pausado: boolean; gastoId: string; proveedor: string | null; concepto: string; total: bigint }
export const listarRecurrentes = (c: Contexto) => conPermiso(c, 'gastos', 'ver', async (tx) =>
  (await tx.execute<Omit<Recurrente, 'total'> & { total: string }>(sql`select r.id, r.cada_meses as "cadaMeses", r.proxima, r.hasta, r.pausado, d.id as "gastoId", d.proveedor, d.total, coalesce((select nullif(l.concepto, '') from lineas_compra l where l.documento_id = d.id order by l.orden limit 1), '') as concepto
    from gastos_recurrentes r join lateral (select v.id, v.proveedor, v.total from compras_resumen v where v.id = r.modelo_id or (v.recurrente_id = r.id and v.estado = 'confirmado') order by v.fecha desc, v.creado_en desc limit 1) d on true
    where r.empresa_id = ${c.empresaId} and r.eliminado_en is null order by r.pausado, r.proxima nulls last, d.proveedor`)).rows.map((x): Recurrente => ({ ...x, total: BigInt(x.total) })))

/**
 * Prepara en borrador los gastos a los que les ha llegado la fecha. Nada se contabiliza sin que la persona lo confirme.
 * Se llama al entrar: si el programa ha estado cerrado, se pone al día.
 */
export const generarRecurrentes = (c: Contexto) => conPermiso(c, 'gastos', 'cambiar', async (tx) => {
  const dia = hoy()
  // Quien entre a la vez se salta los que ya se están haciendo
  const lista = await tx.select().from(gastosRecurrentes).where(and(eq(gastosRecurrentes.empresaId, c.empresaId), eq(gastosRecurrentes.pausado, false), isNull(gastosRecurrentes.eliminadoEn), lte(gastosRecurrentes.proxima, dia))).for('update', { skipLocked: true })
  let hechos = 0
  for (const r of lista) {
    // Se copia el último confirmado: si ha subido la cuota y se corrigió, la siguiente ya sale bien
    const [d] = await tx.select().from(documentosCompra).where(and(eq(documentosCompra.empresaId, c.empresaId), isNull(documentosCompra.eliminadoEn), sql`(${documentosCompra.id} = ${r.modeloId} or (${documentosCompra.recurrenteId} = ${r.id} and ${documentosCompra.estado} = 'confirmado'))`)).orderBy(desc(documentosCompra.fecha), desc(documentosCompra.creadoEn)).limit(1)
    // Se corrigió el original y acabó en la papelera: ya no hay nada que repetir
    if (!d) { await tx.update(gastosRecurrentes).set({ eliminadoEn: new Date() }).where(eq(gastosRecurrentes.id, r.id)); continue }
    const lineas = (await tx.select().from(lineasCompra).where(eq(lineasCompra.documentoId, d.id)).orderBy(asc(lineasCompra.orden))).map(({ concepto, cuenta, base, iva, cuota, deduciblePct, etiquetas }) => ({ concepto, cuenta, base, iva, cuota, deduciblePct, etiquetas }))
    let fecha = r.proxima
    while (fecha && fecha <= dia) {
      const id = await escribirGasto(tx, c, null, {
        clase: CLASES_PAPEL.find((x) => x === d.clase)!, contactoId: d.contactoId, numero: null, fecha, vence: d.vence && sumarDias(fecha, diasEntre(d.fecha, d.vence)), regimen: d.regimen, conDatos: d.conDatos, retencion: d.retencion, cuotaRetencion: d.cuotaRetencion, total: d.total,
        pagadoMedio: null, empleadoId: null, tarjetaId: null, pagadoFecha: null, noDuplicado: false, notas: d.notas, lineas,
      })
      await tx.update(documentosCompra).set({ recurrenteId: r.id, creadoPor: r.creadoPor }).where(eq(documentosCompra.id, id))
      hechos++
      const sigue = cuotaDesde(r.inicio, r.cadaMeses, sumarDias(fecha, 1))
      fecha = r.hasta && sigue > r.hasta ? null : sigue
    }
    await tx.update(gastosRecurrentes).set({ proxima: fecha, actualizadoEn: new Date() }).where(eq(gastosRecurrentes.id, r.id))
  }
  return hechos
})
