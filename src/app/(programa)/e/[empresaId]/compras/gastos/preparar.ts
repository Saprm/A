import { textoFaltaGasto } from '@/modulos/compras/faltas'
import type { Gasto } from '@/modulos/compras/servicio'
import { tarjetasParaPagar } from '@/modulos/compras/tarjetas'
import { aEuros, euros, paraEditar } from '@/modulos/dinero/calculo'
import { fecha } from '@/modulos/dinero/fechas'
import { t } from '@/textos'
import type { GastoGuardado } from './acciones'
import type { EntradaDesplazamiento } from '@/modulos/desplazamientos/esquema'
import { listarEmpleados, tiposPara } from '@/modulos/empleados/servicio'
import type { Contexto } from '@/db/conexion'
import type { EstadoEditor } from './editor'
import type { Personas } from './persona'

export type EstadoViaje = EntradaDesplazamiento

const cifra = (c: bigint) => (c ? paraEditar(aEuros(c), 2) : '')

/** Un gasto guardado, con sus cifras como se escriben. */
export const aEditar = (g: Gasto): EstadoEditor => ({
  clase: g.clase === 'tique' ? 'tique' : 'factura', contactoId: g.contactoId, numero: g.numero ?? '', fecha: g.fecha, vence: g.vence, regimen: g.regimen, conDatos: g.conDatos, retencion: g.retencion, cuotaRetencion: cifra(g.cuotaRetencion), total: cifra(g.total),
  pagadoMedio: g.pagadoMedio, empleadoId: g.empleadoId, tarjetaId: g.tarjetaId, pagadoFecha: g.pagadoFecha, noDuplicado: g.noDuplicado, notas: g.notas ?? '',
  lineas: g.lineas.map((l) => ({ concepto: l.concepto, cuenta: l.cuenta, nombreCuenta: l.nombreCuenta, base: cifra(l.base), iva: l.iva, cuota: cifra(l.cuota), deduciblePct: paraEditar(l.deduciblePct), etiquetas: l.etiquetas.join(', ') })),
})

/** Un desplazamiento guardado, como se escribe. */
export const aViaje = (g: Gasto): EstadoViaje => ({
  empleadoId: g.empleadoId, noDuplicado: g.noDuplicado, notas: g.notas ?? '',
  tramos: g.tramos.map((x) => ({ tipo: x.tipo, fecha: x.fecha, lugar: x.lugar, motivo: x.motivo, cantidad: Number(x.cantidad) ? paraEditar(x.cantidad) : '', precio: paraEditar(x.precio, 2), noche: x.noche, extranjero: x.extranjero })),
})

/** Quién puede haber pagado, para el editor. */
export async function personasDe(c: Contexto, tipoEmpresa: string, todo: boolean): Promise<Personas> {
  return { tarjetas: await tarjetasParaPagar(c), propio: !todo, tipos: tiposPara(tipoEmpresa), lista: todo ? (await listarEmpleados(c)).map(({ id, nombre }) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')) : [] }
}

export const aGuardado = (g: Gasto): GastoGuardado => ({
  id: g.id, errores: {}, faltas: g.faltas.map((cual) => ({ cual, texto: textoFaltaGasto(cual, g) })),
  duplicados: g.duplicados.map((x) => ({ id: x.id, motivo: x.motivo, ajeno: x.ajeno, texto: t('compras.duplicadoDetalle', { cual: x.codigo ?? t('compras.porConfirmar'), numero: x.numero ? ` ${x.numero}` : '', fecha: fecha(x.fecha), total: euros(x.total) }) })),
})
