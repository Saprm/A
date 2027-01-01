import { asc, eq, inArray } from 'drizzle-orm'
import type { Contexto } from '@/db/conexion'
import { documentosCompra, lineasCompra, tramos } from '@/db/esquema'
import { calcularTramo, finTramo } from '@/modulos/compras/dietas'
import { bloquear, empresaDe } from '@/modulos/compras/servicio'
import { RAIZ, subcuenta } from '@/modulos/contabilidad/calculo'
import { sumar } from '@/modulos/dinero/calculo'
import { hoy } from '@/modulos/dinero/fechas'
import { empleadoDe, miEmpleado } from '@/modulos/empleados/servicio'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conGastos } from '@/modulos/permisos/servicio'
import { t } from '@/textos'
import type { DatosDesplazamiento } from './esquema'

/** Kilómetros y dietas de una persona. Por dentro es un gasto más: se confirma, se corrige y va a la papelera como los otros. */
export const guardarDesplazamiento = (c: Contexto, id: string | null, d: DatosDesplazamiento) => conGastos(c, 'cambiar', async (tx, soloMios) => {
  const antes = id ? await bloquear(tx, c, id, soloMios) : null
  if (antes && antes.estado !== 'borrador') throw new NoSePuede(t('compras.yaConfirmado'))
  if (antes && antes.clase !== 'desplazamiento') throw new NoSePuede(t('compras.noExiste'))
  const empleadoId = soloMios ? (await miEmpleado(tx, c)).id : d.empleadoId && (await empleadoDe(tx, c, d.empleadoId)).id
  const filas = d.tramos.map((x, orden) => ({ ...x, noche: x.tipo === 'dieta' && x.noche, extranjero: x.tipo === 'dieta' && x.extranjero, orden })).map((x) => ({ ...x, ...calcularTramo(x) }))
  const total = sumar(filas.map((x) => x.importe)), fecha = filas.map(finTramo).sort().at(-1) ?? hoy()
  const valores = { clase: 'desplazamiento' as const, empleadoId, fecha, conDatos: false, base: total, total, noDuplicado: d.noDuplicado, notas: d.notas, actualizadoEn: new Date() }
  const [doc] = id ? await tx.update(documentosCompra).set(valores).where(eq(documentosCompra.id, id)).returning({ id: documentosCompra.id })
    : await tx.insert(documentosCompra).values({ empresaId: c.empresaId, creadoPor: c.usuarioId, ...valores }).returning({ id: documentosCompra.id })
  const comun = { empresaId: c.empresaId, documentoId: doc!.id }

  const suyos = id ? await tx.select({ id: tramos.id }).from(tramos).where(eq(tramos.documentoId, id)).orderBy(asc(tramos.orden)) : []
  for (const [i, x] of filas.slice(0, suyos.length).entries()) await tx.update(tramos).set(x).where(eq(tramos.id, suyos[i]!.id))
  if (filas.length > suyos.length) await tx.insert(tramos).values(filas.slice(suyos.length).map((x) => ({ ...comun, ...x })))
  if (suyos.length > filas.length) await tx.delete(tramos).where(inArray(tramos.id, suyos.slice(filas.length).map((x) => x.id)))

  // Los gastos de viaje del personal van a la 629 y no llevan IVA
  const linea = { orden: 0, concepto: t('clasesCompra.desplazamiento'), cuenta: subcuenta(RAIZ.viajes, (await empresaDe(tx, c)).longitudCuenta), base: total, iva: 'exenta20', ivaPct: '0', cuota: 0n, deduciblePct: '100', etiquetas: [] }
  const [suya] = id ? await tx.select({ id: lineasCompra.id }).from(lineasCompra).where(eq(lineasCompra.documentoId, id)) : []
  if (suya) await tx.update(lineasCompra).set(linea).where(eq(lineasCompra.id, suya.id))
  else await tx.insert(lineasCompra).values({ ...comun, ...linea })
  return doc!.id
})
