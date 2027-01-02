import { z } from 'zod'
import { D, leerNumero } from '@/modulos/dinero/calculo'
import { esFecha } from '@/modulos/dinero/fechas'
import { t } from '@/textos'
import { aPorcentaje } from './calculo'
import { TIPOS_ACTIVO } from './tipos'

const fecha = z.string().refine(esFecha, t('errores.fecha'))
const centimos = (cero: boolean) => z.string().max(40).default('').transform((v, ctx) => {
  const n = leerNumero(v || '0')
  if (!n || n.lt(0) || n.decimalPlaces() > 2 || n.gt(1e10) || (!cero && n.isZero())) { ctx.addIssue({ code: 'custom', message: t(cero ? 'errores.importeAsiento' : 'errores.importe') }); return z.NEVER }
  return BigInt(n.times(100).toFixed(0))
})

export const esquemaActivo = z.object({
  nombre: z.string().trim().min(1, t('errores.nombre')).max(200, t('errores.largo', { max: 200 })), tipo: z.enum(TIPOS_ACTIVO),
  valor: centimos(false), residual: centimos(true), fechaCompra: fecha, inicio: fecha,
  /** Se escribe de una de las dos maneras. */
  modo: z.enum(['anios', 'porcentaje']).default('anios'), vida: z.string().max(20).default(''),
  previo: centimos(true), previoHasta: z.string().default(''), compraId: z.union([z.uuid(), z.literal('')]).default(''), cuenta: z.string().regex(/^\d{0,12}$/).default(''),
  notas: z.string().trim().max(2000, t('errores.largo', { max: 2000 })).default('').transform((v) => v || null),
}).transform(({ modo, vida, previoHasta, compraId, ...v }, ctx) => {
  const falla = (campo: string, message: string) => ctx.addIssue({ code: 'custom', path: [campo], message })
  const n = leerNumero(vida || '0'), terreno = v.tipo === 'terreno'
  if (!terreno && (!n || n.lte(0) || (modo === 'anios' ? n.gt(200) || n.lt(1) : n.gt(100)) || n.decimalPlaces() > 2)) falla('vida', t(modo === 'anios' ? 'errores.vida' : 'errores.porcentaje'))
  if (v.residual > v.valor) falla('residual', t('errores.residual'))
  if (v.inicio < v.fechaCompra) falla('inicio', t('errores.inicioActivo'))
  if (v.previo && !esFecha(previoHasta)) falla('previoHasta', t('errores.fecha'))
  if (v.previo > v.valor - v.residual) falla('previo', t('errores.previo'))
  return { ...v, porcentaje: terreno || !n || n.lte(0) ? '0' : modo === 'anios' ? aPorcentaje(new D(n)) : n.toString(), previoHasta: v.previo ? previoHasta : null, compraId: compraId || null }
})
export type DatosActivo = z.output<typeof esquemaActivo>

export const esquemaBaja = z.object({ motivo: z.enum(['venta', 'baja']), fecha, precio: centimos(true), /** Una factura, o dónde ha entrado el dinero. */ donde: z.union([z.uuid(), z.enum(['banco', 'caja'])]).default('banco') })
  .transform((v, ctx) => { if (v.motivo === 'venta' && !v.precio) { ctx.addIssue({ code: 'custom', path: ['precio'], message: t('errores.importe') }); return z.NEVER } return v.motivo === 'baja' ? { ...v, precio: 0n } : v })
export type DatosBaja = z.output<typeof esquemaBaja>
