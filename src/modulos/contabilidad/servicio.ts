import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm'
import type { Contexto, Tx } from '@/db/conexion'
import { apuntes, asientos, ASIENTOS_CIERRE, bloqueos, contactos, contadores, cuentas, empleados, empresas, lineasVenta, planCuentas, type TipoAsiento } from '@/db/esquema'
import { sumar } from '@/modulos/dinero/calculo'
import { fecha as verFecha, inicioMes } from '@/modulos/dinero/fechas'
import type { TipoEmpleado } from '@/modulos/compras/tipos'
import { conPermiso } from '@/modulos/permisos/servicio'
import { NoSePuede } from '@/modulos/permisos/calculo'
import type { Motivo } from '@/modulos/ventas/tipos'
import { importeLinea } from '@/modulos/ventas/calculo'
import { nombreMes, t } from '@/textos'
import type { Reparto } from '@/modulos/etiquetas/tipos'
import { explicar, explicarBien, explicarCierre, explicarGasto, explicarManual, explicarReembolso, type DocumentoPorque, type GastoPorque, type Porque } from './porque'
import { NUMERO_RECARGO, RAIZ, raizEmpleado, subcuenta, type ApunteNuevo } from './calculo'

export const POR_PAGINA = 25

/** Siguiente número de una cuenta. Quien llega a la vez espera, así que no hay huecos ni repetidos. */
export async function siguiente(tx: Tx, empresaId: string, clave: string, anio = 0) {
  const [f] = await tx.insert(contadores).values({ empresaId, clave, anio, ultimo: 1 })
    .onConflictDoUpdate({ target: [contadores.empresaId, contadores.clave, contadores.anio], set: { ultimo: sql`${contadores.ultimo} + 1` } })
    .returning({ ultimo: contadores.ultimo })
  return f!.ultimo
}

export type EmpresaPlan = Pick<typeof empresas.$inferSelect, 'id' | 'plan' | 'longitudCuenta'>

async function crearCuenta(tx: Tx, empresaId: string, codigo: string, nombre: string) {
  await tx.insert(cuentas).values({ empresaId, codigo, nombre }).onConflictDoNothing()
  return codigo
}

/** Abre la siguiente subcuenta libre, como 43000001. Una con ese número puede venir ya de los saldos iniciales o de la persona. */
export async function abrirSubcuenta(tx: Tx, e: EmpresaPlan, raiz: string, nombre: string) {
  for (;;) {
    const [x] = await tx.insert(cuentas).values({ empresaId: e.id, codigo: subcuenta(raiz, e.longitudCuenta, await siguiente(tx, e.id, `cuenta:${raiz}`)), nombre }).onConflictDoNothing().returning({ codigo: cuentas.codigo })
    if (x) return x.codigo
  }
}

/** Subcuenta general, como 47700000. La primera vez toma el nombre del cuadro oficial. */
export async function cuentaGeneral(tx: Tx, e: EmpresaPlan, raiz: string) {
  const codigo = subcuenta(raiz, e.longitudCuenta)
  const [oficial] = await tx.select({ nombre: planCuentas.nombre }).from(planCuentas).where(and(eq(planCuentas.plan, e.plan), eq(planCuentas.codigo, raiz)))
  if (!oficial) throw new Error(`Falta la cuenta ${raiz} en el cuadro oficial`)
  return crearCuenta(tx, e.id, codigo, oficial.nombre)
}

export const cuentaRecargo = (tx: Tx, e: EmpresaPlan) => crearCuenta(tx, e.id, subcuenta(RAIZ.iva, e.longitudCuenta, NUMERO_RECARGO), t('asientos.cuentaRecargo'))

/** La subcuenta del cliente, 43000001. Se crea con su primera factura. */
export async function cuentaDeCliente(tx: Tx, e: EmpresaPlan, contacto: { id: string; razonSocial: string; cuentaCliente: string | null }) {
  if (contacto.cuentaCliente) return contacto.cuentaCliente
  const codigo = await abrirSubcuenta(tx, e, RAIZ.clientes, contacto.razonSocial)
  await tx.update(contactos).set({ cuentaCliente: codigo }).where(eq(contactos.id, contacto.id))
  return codigo
}

/** La subcuenta del proveedor: 40000001 o 41000001, y otra si le compras algo que dura años. Sin proveedor, la general. */
export async function cuentaDeProveedor(tx: Tx, e: EmpresaPlan, k: { id: string; razonSocial: string; cuentaProveedor: string | null; cuentaInmovilizado: string | null } | null, raiz: string) {
  if (!k || raiz === RAIZ.inmovilizadoLargo) return cuentaGeneral(tx, e, raiz)
  const campo = raiz === RAIZ.inmovilizado ? 'cuentaInmovilizado' : 'cuentaProveedor'
  if (k[campo]) return k[campo]
  const codigo = await abrirSubcuenta(tx, e, raiz, k.razonSocial)
  await tx.update(contactos).set({ [campo]: codigo }).where(eq(contactos.id, k.id))
  return codigo
}

/** La subcuenta de una persona, 46500001. Se crea la primera vez que se le debe algo. */
export async function cuentaDeEmpleado(tx: Tx, e: EmpresaPlan, x: { id: string; nombre: string; tipo: TipoEmpleado; cuenta: string | null }) {
  if (x.cuenta) return x.cuenta
  const raiz = raizEmpleado(x.tipo), codigo = await abrirSubcuenta(tx, e, raiz, x.nombre)
  await tx.update(empleados).set({ cuenta: codigo }).where(eq(empleados.id, x.id))
  return codigo
}

/** Los apuntes contrarios, para deshacer un asiento sin borrarlo. */
export const alReves = async (tx: Tx, asientoId: string): Promise<ApunteNuevo[]> =>
  (await tx.execute<{ cuenta: string; debe: string; haber: string; reparto: Reparto }>(sql`select cuenta, debe, haber, reparto from apuntes where asiento_id = ${asientoId} order by orden desc`)).rows.map((a) => ({ cuenta: a.cuenta, debe: BigInt(a.haber), haber: BigInt(a.debe), reparto: a.reparto }))

/** Nombre de cada subcuenta: el suyo si ya se usa, o el del cuadro oficial si es la general de una cuenta. Las que no existen no salen. */
/** Lo que paga el autónomo por él mismo va en su libro aparte de la Seguridad Social de sus empleados. */
export const cuentaAutonomo = (e: EmpresaPlan) => subcuenta('642', e.longitudCuenta, 1)
export async function nombresDeCuentas(tx: Tx, e: EmpresaPlan, codigos: string[]) {
  const unicos = [...new Set(codigos.filter(Boolean))], r = new Map<string, string>()
  if (!unicos.length) return r
  for (const x of await tx.select({ codigo: cuentas.codigo, nombre: cuentas.nombre }).from(cuentas).where(and(eq(cuentas.empresaId, e.id), inArray(cuentas.codigo, unicos)))) r.set(x.codigo, x.nombre)
  if (r.size === unicos.length) return r
  for (const x of await tx.select({ codigo: planCuentas.codigo, nombre: planCuentas.nombre }).from(planCuentas).where(and(eq(planCuentas.plan, e.plan), sql`length(${planCuentas.codigo}) >= 3`)).orderBy(asc(sql`length(${planCuentas.codigo})`))) {
    const codigo = subcuenta(x.codigo, e.longitudCuenta)
    if (unicos.includes(codigo) && !r.has(codigo)) r.set(codigo, x.nombre)
  }
  const suya = cuentaAutonomo(e)
  if (unicos.includes(suya) && !r.has(suya)) r.set(suya, t('libros.cuotaAutonomo'))
  return r
}
/** Da de alta las que aún no se habían usado. */
export async function asegurarCuentas(tx: Tx, e: EmpresaPlan, nombres: Map<string, string>) { for (const [codigo, nombre] of nombres) await crearCuenta(tx, e.id, codigo, nombre) }

/** El cierre y la reapertura se compensan entre sí: solo se ven en el diario. Contarlos en un balance o en una cuenta la dejaría a cero el 31 de diciembre. */
export const SIN_CIERRE = sql`s.tipo not in ('cierre', 'reapertura')`
/** Lo que pasa los gastos y los ingresos del año a la 129. En pérdidas y ganancias no se cuenta: los dejaría a cero. */
export const SIN_REGULARIZAR = sql`s.tipo <> 'regularizacion'`

/** Lo que deja a cero el IVA al acabar cada trimestre no es IVA de ninguna factura. */
export const SIN_LIQUIDAR = sql`s.tipo not in ('cierre', 'reapertura', 'liquidacion_iva', 'cambio_modo')`

/** Un asiento del cierre que nadie ha deshecho. */
export const EN_PIE = sql`s.anula_id is null and not exists (select 1 from asientos x where x.anula_id = s.id)`
export const estaCerrado = async (tx: Tx, empresaId: string, anio: number) => (await tx.execute(sql`select 1 from asientos s where s.empresa_id = ${empresaId} and s.ejercicio = ${anio} and s.tipo = 'cierre' and ${EN_PIE}`)).rows.length > 0

/** En un mes o un año cerrados no se crea, cambia ni anula nada. La base de datos lo vuelve a comprobar. */
export async function exigirMesAbierto(tx: Tx, empresaId: string, dia: string, { deshaceCierre = false } = {}) {
  const anio = Number(dia.slice(0, 4))
  if (!deshaceCierre && await estaCerrado(tx, empresaId, anio)) throw new NoSePuede(t('cierre.anioCerrado', { anio }))
  const [e] = await tx.select({ desde: empresas.completaDesde }).from(empresas).where(eq(empresas.id, empresaId))
  if (e?.desde && dia < e.desde) throw new NoSePuede(t('modo.antes', { fecha: verFecha(e.desde) }))
  const [b] = await tx.select({ id: bloqueos.id }).from(bloqueos).where(and(eq(bloqueos.empresaId, empresaId), eq(bloqueos.mes, inicioMes(dia)), isNull(bloqueos.reabiertoEn)))
  if (b) throw new NoSePuede(t('meses.cerrado', { mes: nombreMes(dia) }))
}

type Origen = { documentoId: string } | { compraId: string } | { reembolsoId: string } | { detalle: string; anulaId?: string } | { /** Cierre del año y cambio de modo. */ activoId?: undefined; anulaId?: string } | { activoId: string; anulaId?: string } | { prestamoId: string; anulaId?: string }
/** Guarda un asiento. La base de datos comprueba además que cuadra. */
export async function crearAsiento(tx: Tx, empresaId: string, { apuntes: lineas, ...a }: { fecha: string; tipo: TipoAsiento; concepto: string; apuntes: ApunteNuevo[] } & Origen) {
  await exigirMesAbierto(tx, empresaId, a.fecha, { deshaceCierre: a.tipo === 'cierre' && 'anulaId' in a && !!a.anulaId })
  const ejercicio = Number(a.fecha.slice(0, 4))
  const numero = await siguiente(tx, empresaId, 'asiento', ejercicio)
  const [f] = await tx.insert(asientos).values({ empresaId, ejercicio, numero, ...a }).returning({ id: asientos.id })
  await tx.insert(apuntes).values(lineas.map((x, orden) => ({ ...x, empresaId, asientoId: f!.id, orden })))
  return f!.id
}

type Fechas = { desde?: string; hasta?: string }
const entre = (f: Fechas) => sql`${f.desde ? sql`and s.fecha >= ${f.desde}` : sql``} ${f.hasta ? sql`and s.fecha <= ${f.hasta}` : sql``}`

export type ApunteLista = { id: number; cuenta: string; nombre: string; debe: bigint; haber: bigint; reparto: Reparto }
export type AsientoLista = { id: string; ejercicio: number; numero: number; fecha: string; tipo: TipoAsiento; concepto: string; documentoId: string | null; compraId: string | null; reembolsoId: string | null; activoId: string | null; prestamoId: string | null; /** El que deshace, y el que lo ha deshecho. */ anula: string | null; anulado: string | null; /** Su mes o su año están cerrados. */ cerrado: boolean; /** De qué factura, gasto, persona, bien o préstamo nace. Vacío en los escritos a mano. */ codigo: string; apuntes: ApunteLista[]; total: bigint }

async function conApuntes(tx: Tx, filas: Omit<AsientoLista, 'apuntes' | 'total'>[]): Promise<AsientoLista[]> {
  if (!filas.length) return []
  const { rows } = await tx.execute<{ id: string; asiento: string; cuenta: string; nombre: string; debe: string; haber: string; reparto: Reparto }>(sql`
    select a.id, a.asiento_id as asiento, a.cuenta, c.nombre, a.debe, a.haber, a.reparto from apuntes a
    join cuentas c on c.empresa_id = a.empresa_id and c.codigo = a.cuenta
    where a.asiento_id = any(${`{${filas.map((f) => f.id).join(',')}}`}::uuid[]) order by a.asiento_id, a.orden`)
  const por = Map.groupBy(rows, (r) => r.asiento)
  return filas.map((f) => {
    const suyos = (por.get(f.id) ?? []).map((r) => ({ id: Number(r.id), cuenta: r.cuenta, nombre: r.nombre, debe: BigInt(r.debe), haber: BigInt(r.haber), reparto: r.reparto }))
    return { ...f, apuntes: suyos, total: sumar(suyos.map((a) => a.debe)) }
  })
}

const COLUMNAS = sql`s.id, s.ejercicio, s.numero, s.fecha, s.tipo, s.concepto, s.documento_id as "documentoId", s.compra_id as "compraId", s.reembolso_id as "reembolsoId", s.activo_id as "activoId", s.prestamo_id as "prestamoId", coalesce(d.codigo, k.codigo, p.nombre, v.nombre, o.nombre, '') as codigo, s.anula_id as anula, (select x.id from asientos x where x.anula_id = s.id) as anulado,
  exists (select 1 from bloqueos b where b.empresa_id = s.empresa_id and b.mes = date_trunc('month', s.fecha::timestamp)::date and b.reabierto_en is null)
  or exists (select 1 from asientos z where z.empresa_id = s.empresa_id and z.ejercicio = s.ejercicio and z.tipo = 'cierre' and z.anula_id is null and not exists (select 1 from asientos x where x.anula_id = z.id))
  or exists (select 1 from empresas e where e.id = s.empresa_id and e.completa_desde > s.fecha) as cerrado`
const ORIGEN = sql`left join documentos_venta d on d.id = s.documento_id left join documentos_compra k on k.id = s.compra_id left join reembolsos r on r.id = s.reembolso_id left join empleados p on p.id = r.empleado_id left join activos v on v.id = s.activo_id left join prestamos o on o.id = s.prestamo_id`

/** Diario, del más reciente al más antiguo. */
export const listarAsientos = (c: Contexto, f: Fechas & { q?: string; pagina?: number }, porPagina = POR_PAGINA) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const q = f.q?.trim()
  const donde = sql`s.empresa_id = ${c.empresaId} ${entre(f)} ${q ? sql`and (sin_tildes(s.concepto) like '%' || sin_tildes(${q.replace(/[\\%_]/g, '\\$&')}) || '%' or s.numero::text = ${q})` : sql``}`
  const pagina = f.pagina ?? 1
  const [{ rows }, { rows: [n] }] = [
    await tx.execute<Omit<AsientoLista, 'apuntes' | 'total'>>(sql`select ${COLUMNAS} from asientos s ${ORIGEN} where ${donde}
      order by s.fecha desc, s.ejercicio desc, s.numero desc limit ${porPagina} offset ${(pagina - 1) * porPagina}`),
    await tx.execute<{ n: number }>(sql`select count(*)::int as n from asientos s where ${donde}`),
  ]
  return { filas: await conApuntes(tx, rows), cuantos: n!.n }
})

export const obtenerAsiento = (c: Contexto, id: string) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const { rows } = await tx.execute<Omit<AsientoLista, 'apuntes' | 'total'>>(sql`select ${COLUMNAS} from asientos s ${ORIGEN} where s.id = ${id}`)
  return (await conApuntes(tx, rows))[0] ?? null
})

/** Los del cierre de un año que siguen en pie, y la apertura del siguiente. */
export const asientosDelCierre = (c: Contexto, anio: number) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const { rows } = await tx.execute<Omit<AsientoLista, 'apuntes' | 'total'>>(sql`select ${COLUMNAS} from asientos s ${ORIGEN} where s.empresa_id = ${c.empresaId} and ${EN_PIE} and (s.ejercicio = ${anio} and s.tipo in ('liquidacion_iva', 'existencias', 'impuesto', 'titular', 'regularizacion', 'cierre') or s.ejercicio = ${anio + 1} and s.tipo = 'reapertura') order by s.fecha, s.numero`)
  return conApuntes(tx, rows)
})

/** Los asientos de una factura y de sus cobros, de un gasto y de sus pagos, de un bien o de un préstamo. */
export const asientosDeDocumento = (c: Contexto, documentoId: string) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const { rows } = await tx.execute<Omit<AsientoLista, 'apuntes' | 'total'>>(sql`select ${COLUMNAS} from asientos s ${ORIGEN}
    where s.documento_id = ${documentoId} or s.compra_id = ${documentoId} or s.activo_id = ${documentoId} or s.prestamo_id = ${documentoId} order by s.creado_en, s.ejercicio, s.numero`)
  return conApuntes(tx, rows)
})

export type CuentaLista = { codigo: string; nombre: string; debe: bigint; haber: bigint; activa: boolean }

/** Subcuentas de la empresa con sus sumas. */
export const listarCuentas = (c: Contexto, f: Fechas & { q?: string; soloConMovimientos?: boolean }) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const q = f.q?.trim().replace(/[\\%_]/g, '\\$&')
  const { rows } = await tx.execute<{ codigo: string; nombre: string; debe: string; haber: string; activa: boolean }>(sql`
    select c.codigo, c.nombre, c.activa, coalesce(m.debe, 0) as debe, coalesce(m.haber, 0) as haber from cuentas c
    left join (select a.cuenta, sum(a.debe) as debe, sum(a.haber) as haber from apuntes a join asientos s on s.id = a.asiento_id
      where a.empresa_id = ${c.empresaId} and ${SIN_CIERRE} ${entre(f)} group by a.cuenta) m on m.cuenta = c.codigo
    where c.empresa_id = ${c.empresaId} ${f.soloConMovimientos ? sql`and m.cuenta is not null` : sql``}
      ${q ? sql`and (c.codigo like ${`${q}%`} or sin_tildes(c.nombre) like '%' || sin_tildes(${q}) || '%')` : sql``}
    order by c.codigo limit 1000`)
  return rows.map((r) => ({ ...r, debe: BigInt(r.debe), haber: BigInt(r.haber) }))
})

export type LineaMayor = { asientoId: string; ejercicio: number; numero: number; fecha: string; concepto: string; debe: bigint; haber: bigint; saldo: bigint }

/** Movimientos de una cuenta con su saldo acumulado, en orden de fecha. */
export const mayor = (c: Contexto, codigo: string, f: Fechas & { pagina?: number }) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const [cuenta] = await tx.select().from(cuentas).where(and(eq(cuentas.empresaId, c.empresaId), eq(cuentas.codigo, codigo)))
  if (!cuenta) return null
  const pagina = f.pagina ?? 1
  // El saldo se acumula desde el primer movimiento y las fechas se filtran después
  const { rows } = await tx.execute<Record<'debe' | 'haber' | 'saldo', string> & Pick<LineaMayor, 'asientoId' | 'ejercicio' | 'numero' | 'fecha' | 'concepto'>>(sql`
    select * from (select s.id as "asientoId", s.ejercicio, s.numero, s.fecha, s.concepto, a.debe, a.haber,
      sum(a.debe - a.haber) over (order by s.fecha, s.ejercicio, s.tipo <> 'apertura', s.numero, a.orden) as saldo, a.orden, s.tipo <> 'apertura' as normal
      from apuntes a join asientos s on s.id = a.asiento_id where a.empresa_id = ${c.empresaId} and a.cuenta = ${codigo} and ${SIN_CIERRE}) s
    where true ${entre(f)} order by s.fecha, s.ejercicio, s.normal, s.numero, s.orden limit ${POR_PAGINA} offset ${(pagina - 1) * POR_PAGINA}`)
  const { rows: [t_] } = await tx.execute<{ n: number; debe: string; haber: string; anterior: string }>(sql`
    select (count(*) filter (where true ${entre(f)}))::int as n, coalesce(sum(a.debe) filter (where true ${entre(f)}), 0) as debe, coalesce(sum(a.haber) filter (where true ${entre(f)}), 0) as haber,
      coalesce(sum(a.debe - a.haber) filter (where ${f.desde ? sql`s.fecha < ${f.desde}` : sql`false`}), 0) as anterior
    from apuntes a join asientos s on s.id = a.asiento_id where a.empresa_id = ${c.empresaId} and a.cuenta = ${codigo} and ${SIN_CIERRE}`)
  const debe = BigInt(t_!.debe), haber = BigInt(t_!.haber), anterior = BigInt(t_!.anterior)
  return {
    cuenta, cuantos: t_!.n, debe, haber, anterior, saldo: anterior + debe - haber,
    filas: rows.map((r) => ({ ...r, debe: BigInt(r.debe), haber: BigInt(r.haber), saldo: BigInt(r.saldo) })) as LineaMayor[],
  }
})

/** Cuadro oficial del plan elegido por la empresa. */
export const cuadroOficial = (c: Contexto, q?: string) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const busca = q?.trim().replace(/[\\%_]/g, '\\$&')
  const [e] = await tx.select({ plan: empresas.plan }).from(empresas).where(eq(empresas.id, c.empresaId))
  return tx.select({ codigo: planCuentas.codigo, nombre: planCuentas.nombre }).from(planCuentas)
    .where(and(eq(planCuentas.plan, e!.plan), busca ? sql`(${planCuentas.codigo} like ${`${busca}%`} or sin_tildes(${planCuentas.nombre}) like '%' || sin_tildes(${busca}) || '%')` : undefined))
    .orderBy(asc(planCuentas.codigo))
})

/** Subcuenta propia, colgada de una cuenta del cuadro oficial. */
export const anadirCuenta = (c: Contexto, d: { codigo: string; nombre: string }) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const [e] = await tx.select().from(empresas).where(eq(empresas.id, c.empresaId))
  if (d.codigo.length !== e!.longitudCuenta) throw new NoSePuede(t('cuentas.longitud', { n: e!.longitudCuenta }), 'codigo')
  const oficiales = await tx.select({ codigo: planCuentas.codigo }).from(planCuentas).where(eq(planCuentas.plan, e!.plan))
  if (!oficiales.some((o) => o.codigo.length >= 3 && d.codigo.startsWith(o.codigo))) throw new NoSePuede(t('cuentas.sinRaiz'), 'codigo')
  if ([RAIZ.clientes, RAIZ.proveedores, RAIZ.acreedores, RAIZ.inmovilizado].some((x) => d.codigo.startsWith(x))) throw new NoSePuede(t('cuentas.deCliente'), 'codigo')
  const r = await tx.insert(cuentas).values({ empresaId: c.empresaId, ...d }).onConflictDoNothing().returning({ codigo: cuentas.codigo })
  if (!r.length) throw new NoSePuede(t('cuentas.repetida'), 'codigo')
})

/** Una cuenta no se borra: se cambia su nombre o deja de ofrecerse. Sus movimientos siguen ahí. */
export const cambiarCuenta = (c: Contexto, codigo: string, d: { nombre?: string; activa?: boolean }) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const r = await tx.update(cuentas).set({ ...d, actualizadoEn: new Date() }).where(and(eq(cuentas.empresaId, c.empresaId), eq(cuentas.codigo, codigo))).returning({ codigo: cuentas.codigo })
  if (!r.length) throw new NoSePuede(t('cuentas.noExiste'))
})

/** Datos de las facturas que hacen falta para explicar sus asientos. */
export const datosPorque = (c: Contexto, documentos: string[]) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  if (!documentos.length) return new Map<string, DocumentoPorque>()
  const { rows } = await tx.execute<{ id: string; codigo: string; cliente: string; base: string; iva: string; retencion: string; pct: string; pendiente: string; conIva: boolean; recargo: string; suplidos: string; motivo: Motivo | null; original: string | null; conCliente: boolean; desglose: DocumentoPorque['desglose'] }>(sql`
    select d.id, d.codigo, v.cliente, d.base, d.cuota_iva as iva, d.cuota_retencion as retencion, d.retencion_pct as pct, v.pendiente, d.precios_con_iva as "conIva", d.cuota_recargo as recargo, d.suplidos, d.motivo, o.codigo as original, d.cliente is not null as "conCliente", d.desglose
    from documentos_venta d left join documentos_venta o on o.id = d.rectifica_id join ventas_resumen v on v.id = d.id where d.id = any(${`{${[...new Set(documentos)].join(',')}}`}::uuid[])`)
  const lineas = Map.groupBy(await tx.select().from(lineasVenta).where(inArray(lineasVenta.documentoId, rows.map((r) => r.id))), (l) => l.documentoId)
  // Todo lo descontado: lo que valdrían las líneas enteras, menos lo que se ha facturado
  const descuento = (r: (typeof rows)[number]) => (lineas.get(r.id) ?? []).filter((l) => l.tipo !== 'suplido').reduce((s, l) => s + importeLinea({ cantidad: l.cantidad, precio: l.precio }), 0n) - BigInt(r.base) - (r.conIva ? BigInt(r.iva) : 0n)
  return new Map(rows.map((r): [string, DocumentoPorque] => [r.id, { descuento: descuento(r), codigo: r.codigo, motivo: r.motivo, original: r.original, cuotaRecargo: BigInt(r.recargo), suplidos: BigInt(r.suplidos), cliente: r.conCliente ? r.cliente : t('ventas.sinIdentificar'), base: BigInt(r.base), cuotaIva: BigInt(r.iva), cuotaRetencion: BigInt(r.retencion), retencionPct: r.pct, pendiente: BigInt(r.pendiente), desglose: r.desglose }]))
})

const datosPorqueGasto = (c: Contexto, compras: string[]) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  if (!compras.length) return new Map<string, GastoPorque>()
  const { rows } = await tx.execute<{ id: string; codigo: string; numero: string | null; proveedor: string | null; regimen: GastoPorque['regimen']; base: string; iva: string; noDeducible: string; retencion: string; pct: string; pendiente: string; clase: GastoPorque['clase']; persona: string | null }>(sql`
    select d.id, d.codigo, d.numero, v.proveedor, d.regimen, d.base, d.cuota_iva as iva, d.no_deducible as "noDeducible", d.cuota_retencion as retencion, d.retencion_pct as pct, v.pendiente, d.clase, e.nombre as persona
    from documentos_compra d left join compras_resumen v on v.id = d.id left join empleados e on e.id = d.empleado_id where d.id = any(${`{${[...new Set(compras)].join(',')}}`}::uuid[])`)
  return new Map(rows.map((r): [string, GastoPorque] => [r.id, { codigo: r.codigo, numero: r.numero, proveedor: r.proveedor ?? t('compras.sinProveedor'), regimen: r.regimen, base: BigInt(r.base), cuotaIva: BigInt(r.iva), noDeducible: BigInt(r.noDeducible), cuotaRetencion: BigInt(r.retencion), retencionPct: r.pct, pendiente: BigInt(r.pendiente ?? 0), clase: r.clase, persona: r.persona ?? '' }]))
})

/** «¿Por qué?» de cada asiento, venga de una venta o de una compra. */
export async function explicaciones(c: Contexto, lista: AsientoLista[]): Promise<Map<string, Porque>> {
  const [ventas, compras] = await Promise.all([datosPorque(c, lista.flatMap((a) => a.documentoId ?? [])), datosPorqueGasto(c, lista.flatMap((a) => a.compraId ?? []))])
  return new Map(lista.map((a) => [a.id, a.tipo === 'manual' || a.tipo === 'apertura' ? explicarManual(a) : (ASIENTOS_CIERRE as readonly string[]).includes(a.tipo) ? explicarCierre(a) : a.activoId || a.prestamoId ? explicarBien(a) : a.reembolsoId ? explicarReembolso(a) : a.compraId ? explicarGasto(a, compras.get(a.compraId)!) : explicar(a, ventas.get(a.documentoId!)!)]))
}
