import { randomUUID } from 'node:crypto'
import { and, asc, eq, isNull, sql } from 'drizzle-orm'
import type { Contexto, Tx } from '@/db/conexion'
import { empleados, empresas, reembolsos } from '@/db/esquema'
import type { DatosEmpleado } from '@/modulos/compras/esquema'
import type { TipoEmpleado } from '@/modulos/compras/tipos'
import { asientoPago, raizMedio } from '@/modulos/contabilidad/calculo'
import { alReves, crearAsiento, cuentaDeEmpleado, cuentaGeneral, exigirMesAbierto } from '@/modulos/contabilidad/servicio'
import { euros } from '@/modulos/dinero/calculo'
import { hoy } from '@/modulos/dinero/fechas'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conGastos, conPermiso } from '@/modulos/permisos/servicio'
import type { MedioCobro } from '@/modulos/ventas/tipos'
import { t } from '@/textos'

export type Saldo = { id: string; nombre: string; tipo: TipoEmpleado; /** Lo que se le debe. Negativo si se le ha devuelto de más. */ saldo: bigint }

export async function empleadoDe(tx: Tx, c: Contexto, id: string) {
  const [e] = await tx.select().from(empleados).where(and(eq(empleados.empresaId, c.empresaId), eq(empleados.id, id)))
  if (!e) throw new NoSePuede(t('devolver.noExiste'))
  return e
}

/** La ficha de quien está usando el programa. Se crea la primera vez que paga algo de su bolsillo o viaja. */
export async function miEmpleado(tx: Tx, c: Contexto) {
  await tx.execute(sql`insert into empleados (empresa_id, nombre, usuario_id) select ${c.empresaId}, nombre, id from usuarios where id = ${c.usuarioId} on conflict (empresa_id, usuario_id) do nothing`)
  return (await tx.select().from(empleados).where(and(eq(empleados.empresaId, c.empresaId), eq(empleados.usuarioId, c.usuarioId))))[0]!
}

export async function saldoDe(tx: Tx, id: string) {
  const { rows: [r] } = await tx.execute<{ saldo: string }>(sql`select saldo from saldos_empleados where id = ${id}`)
  return BigInt(r?.saldo ?? 0)
}

/** Personas a las que se les puede deber dinero. Quien solo accede a lo suyo se ve a sí mismo. */
export const listarEmpleados = (c: Contexto) => conGastos(c, 'ver', async (tx, soloMios) =>
  (await tx.execute<Omit<Saldo, 'saldo'> & { saldo: string }>(sql`select id, nombre, tipo, saldo from saldos_empleados where empresa_id = ${c.empresaId} ${soloMios ? sql`and usuario_id = ${c.usuarioId}` : sql``} order by saldo = 0, sin_tildes(nombre)`)).rows.map((x): Saldo => ({ ...x, saldo: BigInt(x.saldo) })))

/** Solo un autónomo es el titular de su negocio, y solo una sociedad tiene socios. */
export const tiposPara = (tipoEmpresa: string): TipoEmpleado[] => ['empleado', tipoEmpresa === 'autonomo' ? 'titular' : 'socio']

export const guardarEmpleado = (c: Contexto, id: string | null, d: DatosEmpleado) => conPermiso(c, 'gastos', 'cambiar', async (tx) => {
  const [empresa] = await tx.select({ tipo: empresas.tipo }).from(empresas).where(eq(empresas.id, c.empresaId))
  const antes = id ? await empleadoDe(tx, c, id) : null
  if (antes?.cuenta && antes.tipo !== d.tipo) throw new NoSePuede(t('devolver.tipoFijo'), 'tipo')
  if (antes?.tipo !== d.tipo && !tiposPara(empresa!.tipo).includes(d.tipo)) throw new NoSePuede(t('errores.tipoContacto'), 'tipo')
  const [igual] = await tx.select({ id: empleados.id }).from(empleados).where(and(eq(empleados.empresaId, c.empresaId), isNull(empleados.eliminadoEn), sql`sin_tildes(${empleados.nombre}) = sin_tildes(${d.nombre})`, id ? sql`${empleados.id} <> ${id}` : undefined)).orderBy(asc(empleados.creadoEn)).limit(1)
  if (igual) throw new NoSePuede(t('devolver.yaExiste'), 'nombre')
  const [e] = id ? await tx.update(empleados).set({ ...d, actualizadoEn: new Date() }).where(eq(empleados.id, id)).returning({ id: empleados.id }) : await tx.insert(empleados).values({ empresaId: c.empresaId, ...d }).returning({ id: empleados.id })
  return e!.id
})

export type MovimientoEmpleado = { que: 'gasto' | 'desplazamiento' | 'reembolso'; id: string; fecha: string; importe: bigint; texto: string; anulado: boolean; /** Lo apuntó otra persona y no puede abrirlo. */ ajeno: boolean }
/** Lo que ha adelantado una persona y lo que se le ha devuelto, de lo último a lo primero. */
export const obtenerEmpleado = (c: Contexto, id: string) => conGastos(c, 'ver', async (tx, soloMios) => {
  const [e] = await tx.select().from(empleados).where(and(eq(empleados.empresaId, c.empresaId), eq(empleados.id, id), soloMios ? eq(empleados.usuarioId, c.usuarioId) : undefined))
  if (!e) return null
  const ajeno = soloMios ? sql`d.creado_por <> ${c.usuarioId}` : sql`false`
  const { rows } = await tx.execute<Omit<MovimientoEmpleado, 'importe'> & { importe: string }>(sql`select que, id, fecha, importe, texto, anulado, ajeno from (
    select 'gasto' as que, d.id, p.fecha, p.importe, concat_ws(' · ', d.codigo, coalesce(d.proveedor ->> 'razonSocial', (select nullif(l.concepto, '') from lineas_compra l where l.documento_id = d.id order by l.orden limit 1)), d.numero) as texto, false as anulado, ${ajeno} as ajeno, p.creado_en from documentos_compra d join pagos p on p.documento_id = d.id where d.empleado_id = ${id} and p.medio = 'empleado' and p.anulado_en is null
    union all select 'desplazamiento', d.id, d.fecha, d.total, d.codigo, false, ${ajeno}, d.confirmado_en from documentos_compra d where d.empleado_id = ${id} and d.clase = 'desplazamiento' and d.estado = 'confirmado'
    union all select 'reembolso', r.id, r.fecha, -r.importe, r.medio, r.anulado_en is not null, false, r.creado_en from reembolsos r where r.empleado_id = ${id}) x
    order by fecha desc, creado_en desc limit 300`)
  return { id: e.id, nombre: e.nombre, tipo: e.tipo, cuenta: e.cuenta, saldo: await saldoDe(tx, id), movimientos: rows.map((x): MovimientoEmpleado => ({ ...x, importe: BigInt(x.importe) })) }
})

/** Le devuelve a la persona lo que ha adelantado, con su asiento. */
export const devolver = (c: Contexto, id: string, x: { fecha: string; importe: bigint; medio: MedioCobro }) => conPermiso(c, 'gastos', 'cambiar', async (tx) => {
  // Dos devoluciones a la vez: la segunda espera y ve lo que queda
  await tx.select({ id: empleados.id }).from(empleados).where(eq(empleados.id, id)).for('update')
  const e = await empleadoDe(tx, c, id), saldo = await saldoDe(tx, id)
  if (saldo <= 0n) throw new NoSePuede(t('devolver.nada'))
  if (x.importe > saldo) throw new NoSePuede(t('devolver.demasiado', { saldo: euros(saldo) }), 'importe')
  if (x.fecha > hoy()) throw new NoSePuede(t('pagos.fechaFutura'), 'fecha')
  const [empresa] = await tx.select().from(empresas).where(eq(empresas.id, c.empresaId)), reembolsoId = randomUUID()
  const asientoId = await crearAsiento(tx, c.empresaId, {
    fecha: x.fecha, tipo: 'reembolso', concepto: t('devolver.concepto', { persona: e.nombre }), reembolsoId,
    apuntes: asientoPago(x.importe, { tesoreria: await cuentaGeneral(tx, empresa!, raizMedio(x.medio)), proveedor: await cuentaDeEmpleado(tx, empresa!, e) }),
  })
  await tx.insert(reembolsos).values({ id: reembolsoId, empresaId: c.empresaId, empleadoId: id, ...x, asientoId })
  return { queda: saldo - x.importe }
})

export const anularReembolso = (c: Contexto, id: string) => conPermiso(c, 'gastos', 'cambiar', async (tx) => {
  const [r] = await tx.select().from(reembolsos).where(and(eq(reembolsos.empresaId, c.empresaId), eq(reembolsos.id, id))).for('update')
  if (!r) throw new NoSePuede(t('devolver.sinReembolso'))
  if (r.anuladoEn) throw new NoSePuede(t('pagos.yaAnulado'))
  await exigirMesAbierto(tx, c.empresaId, r.fecha)
  const e = await empleadoDe(tx, c, r.empleadoId)
  const asientoAnulacionId = await crearAsiento(tx, c.empresaId, { fecha: hoy(), tipo: 'anulacion_reembolso', concepto: t('devolver.conceptoAnulacion', { persona: e.nombre }), reembolsoId: id, apuntes: await alReves(tx, r.asientoId) })
  await tx.update(reembolsos).set({ anuladoEn: new Date(), asientoAnulacionId }).where(eq(reembolsos.id, id))
})
