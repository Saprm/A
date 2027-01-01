import { textoFaltaGasto } from '@/modulos/compras/faltas'
import type { Gasto } from '@/modulos/compras/servicio'
import { aEuros, euros, paraEditar } from '@/modulos/dinero/calculo'
import { fecha } from '@/modulos/dinero/fechas'
import { t } from '@/textos'
import type { GastoGuardado } from './acciones'
import type { EstadoEditor } from './editor'

const cifra = (c: bigint) => (c ? paraEditar(aEuros(c), 2) : '')

/** Un gasto guardado, con sus cifras como se escriben. */
export const aEditar = (g: Gasto): EstadoEditor => ({
  clase: g.clase, contactoId: g.contactoId, numero: g.numero ?? '', fecha: g.fecha, vence: g.vence, regimen: g.regimen, conDatos: g.conDatos, retencion: g.retencion, cuotaRetencion: cifra(g.cuotaRetencion), total: cifra(g.total),
  pagadoMedio: g.pagadoMedio, pagadoFecha: g.pagadoFecha, noDuplicado: g.noDuplicado, notas: g.notas ?? '',
  lineas: g.lineas.map((l) => ({ concepto: l.concepto, cuenta: l.cuenta, nombreCuenta: l.nombreCuenta, base: cifra(l.base), iva: l.iva, cuota: cifra(l.cuota), deduciblePct: paraEditar(l.deduciblePct), etiquetas: l.etiquetas.join(', ') })),
})

export const aGuardado = (g: Gasto): GastoGuardado => ({
  id: g.id, errores: {}, faltas: g.faltas.map((cual) => ({ cual, texto: textoFaltaGasto(cual, g) })),
  duplicados: g.duplicados.map((x) => ({ id: x.id, motivo: x.motivo, ajeno: x.ajeno, texto: t('compras.duplicadoDetalle', { cual: x.codigo ?? t('compras.porConfirmar'), numero: x.numero ? ` ${x.numero}` : '', fecha: fecha(x.fecha), total: euros(x.total) }) })),
})
