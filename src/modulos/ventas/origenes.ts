import { sql } from 'drizzle-orm'
import type { Tx } from '@/db/conexion'
import type { Avance, ClasePrevio } from '@/modulos/previos/tipos'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { t } from '@/textos'

// Cada línea recuerda de qué línea sale. Con eso se sabe cuánto queda por servir y por facturar

const ids = (lista: string[]) => sql`any(${`{${lista.join(',')}}`}::uuid[])`
const unicos = (lista: (string | null | undefined)[]) => [...new Set(lista.filter((x): x is string => !!x))]

/** Líneas de las que salen las de un documento. */
export async function origenesDe(tx: Tx, clase: ClasePrevio | 'factura', id: string) {
  const { rows } = await tx.execute<{ id: string }>(sql`select distinct origen_id as id from ${sql.raw(clase === 'factura' ? 'lineas_venta' : 'lineas_previas')} where documento_id = ${id} and origen_id is not null`)
  return rows.map((x) => x.id)
}

/**
 * Vuelve a contar lo pasado a otros documentos, lo servido y lo facturado de unas líneas, y de las que están antes que ellas.
 * Con `sinPasarse`, se niega si ya se había pasado todo: sirve para no facturar dos veces al recuperar un borrador de la papelera.
 */
export async function refrescar(tx: Tx, lineas: (string | null | undefined)[], sinPasarse = false) {
  let quedan = unicos(lineas)
  while (quedan.length) {
    const cuales = ids(quedan)
    // Quien esté usando el mismo pedido o albarán a la vez espera aquí
    await tx.execute(sql`select id from documentos_previos where id in (select documento_id from lineas_previas where id = ${cuales}) order by id for update`)
    // Una proforma no gasta nada, y un pedido cancelado solo lo que llegó a servirse
    const { rows } = await tx.execute<{ pasada: boolean }>(sql`
      update lineas_previas l set tomado = n.tomado, servido = n.servido, facturado = n.facturado from (
        select o.id, coalesce(sum(x.tomado), 0) as tomado, coalesce(sum(x.servido), 0) as servido, coalesce(sum(x.facturado), 0) as facturado
        from lineas_previas o left join lateral (
          select h.cantidad as tomado, case when d.estado = 'emitida' then h.cantidad else 0 end as servido, case when d.estado = 'emitida' then h.cantidad else 0 end as facturado
          from lineas_venta h join documentos_venta d on d.id = h.documento_id where h.origen_id = o.id and d.eliminado_en is null
          union all
          select case when d.clase = 'proforma' or d.estado = 'cancelado' then h.tomado else h.cantidad end,
            case when d.clase = 'albaran' then case when d.estado = 'entregado' then h.cantidad else 0 end else h.servido end, h.facturado
          from lineas_previas h join documentos_previos d on d.id = h.documento_id where h.origen_id = o.id and d.eliminado_en is null
        ) x on true where o.id = ${cuales} group by o.id
      ) n where l.id = n.id returning sign(l.cantidad) * (l.tomado - l.cantidad) > 0 as pasada`)
    if (sinPasarse && rows.some((x) => x.pasada)) throw new NoSePuede(t('previos.yaPasado'))
    const avance = (campo: string) => sql.raw(`case when bool_and(sign(cantidad) * (${campo} - cantidad) >= 0) then 'todo' when bool_or(${campo} <> 0) then 'parte' else 'nada' end as ${campo}`)
    await tx.execute(sql`
      update documentos_previos d set tomado = n.tomado, servido = n.servido, facturado = n.facturado from (
        select documento_id, ${avance('tomado')}, ${avance('servido')}, ${avance('facturado')} from lineas_previas
        where cantidad <> 0 and documento_id in (select documento_id from lineas_previas where id = ${cuales}) group by documento_id
      ) n where d.id = n.documento_id and (d.tomado, d.servido, d.facturado) is distinct from (n.tomado, n.servido, n.facturado)`)
    const { rows: antes } = await tx.execute<{ id: string }>(sql`select distinct origen_id as id from lineas_previas where id = ${cuales} and origen_id is not null`)
    quedan = antes.map((x) => x.id)
  }
}

export type Enlace = { id: string; clase: ClasePrevio; codigo: string | null; fecha: string; servido?: Avance }

/** Documentos de los que salen unas líneas. */
export async function documentosOrigen(tx: Tx, lineas: (string | null)[]): Promise<Enlace[]> {
  const cuales = unicos(lineas)
  if (!cuales.length) return []
  return (await tx.execute<Enlace>(sql`select id, clase, codigo, fecha, servido from documentos_previos where id in (select documento_id from lineas_previas where id = ${ids(cuales)}) order by fecha, codigo`)).rows
}

export const contratoDe = async (tx: Tx, id: string) => (await tx.execute<Enlace>(sql`select id, clase, codigo, fecha from documentos_previos where id = ${id}`)).rows
