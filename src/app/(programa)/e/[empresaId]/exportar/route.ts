import { situacionCompra } from '@/modulos/compras/calculo'
import { listarGastos } from '@/modulos/compras/servicio'
import { CLASES_COMPRA, SITUACIONES_COMPRA } from '@/modulos/compras/tipos'
import { listarContactos } from '@/modulos/contactos/servicio'
import { listarAsientos } from '@/modulos/contabilidad/servicio'
import { importe, numero } from '@/modulos/dinero/calculo'
import { esFecha, fecha, hoy } from '@/modulos/dinero/fechas'
import { SinPermiso } from '@/modulos/permisos/calculo'
import { listarPrevios } from '@/modulos/previos/servicio'
import { claseDeRuta, situacionPrevio, SITUACIONES_PREVIO, textoLimite } from '@/modulos/previos/tipos'
import { listarProductos } from '@/modulos/productos/servicio'
import { exigirEmpresa } from '@/modulos/sesion/servicio'
import { situacion } from '@/modulos/ventas/calculo'
import { listarFacturas } from '@/modulos/ventas/servicio'
import { CLASES_FACTURA, SITUACIONES } from '@/modulos/ventas/tipos'
import { t } from '@/textos'

const TOPE = 100_000
// Los importes van sin punto de miles, para que Excel los lea como números
const cifra = (c: bigint) => importe(c).replace(/\./g, '')
/** Un texto que empieza por = + - @ podría ejecutarse como fórmula al abrirlo en Excel. */
const celda = (v: string) => { const s = /^[=+\-@\t\r]/.test(v) && !/^-?[\d.,]+$/.test(v) ? `'${v}` : v; return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }

export async function GET(peticion: Request, { params }: { params: Promise<{ empresaId: string }> }) {
  const { contexto: c } = await exigirEmpresa((await params).empresaId)
  const p = Object.fromEntries(new URL(peticion.url).searchParams) as Record<string, string | undefined>
  const f = (v?: string) => (v && esFecha(v) ? v : undefined)
  const rango = { q: p.q, desde: f(p.desde), hasta: f(p.hasta) }
  const filas: string[][] = []
  try {
    if (p.que === 'facturas') {
      filas.push([t('ventas.codigo'), t('ventas.clase'), t('ventas.fecha'), t('ventas.cliente'), t('ventas.base'), t('ventas.total'), t('ventas.pendiente'), t('ventas.vence'), t('ventas.estado')])
      const r = await listarFacturas(c, { ...rango, clase: CLASES_FACTURA.find((k) => k === p.clase), situacion: SITUACIONES.find((s) => s === p.situacion) }, TOPE)
      for (const x of r.filas) filas.push([x.codigo ?? '', t(`clases.${x.clase}`), fecha(x.fecha), x.cliente ?? '', cifra(x.base), cifra(x.total), cifra(x.pendiente), x.vence && x.pendiente > 0n ? fecha(x.vence) : '', t(`situaciones.${situacion(x, hoy())}`)])
    } else if (claseDeRuta(p.que ?? '')) {
      const clase = claseDeRuta(p.que!)!
      filas.push([t('ventas.codigo'), t('ventas.fecha'), t('ventas.cliente'), t('ventas.base'), t('ventas.total'), t(textoLimite(clase)), t('ventas.estado')])
      const r = await listarPrevios(c, { ...rango, clase, situacion: SITUACIONES_PREVIO[clase].find((s) => s === p.situacion) }, TOPE)
      for (const x of r.filas) filas.push([x.codigo ?? '', fecha(x.fecha), x.cliente ?? '', cifra(x.base), cifra(x.total), x.fechaLimite ? fecha(x.fechaLimite) : '', t(`situacionesPrevio.${situacionPrevio(x, hoy())}`)])
    } else if (p.que === 'gastos') {
      filas.push([t('compras.registro'), t('ventas.clase'), t('compras.numero'), t('ventas.fecha'), t('compras.proveedor'), t('ventas.base'), t('ventas.total'), t('ventas.pendiente'), t('ventas.vence'), t('ventas.estado')])
      const r = await listarGastos(c, { ...rango, clase: CLASES_COMPRA.find((k) => k === p.clase), situacion: SITUACIONES_COMPRA.find((s) => s === p.situacion) }, TOPE)
      for (const x of r.filas) filas.push([x.codigo ?? '', t(`clasesCompra.${x.clase}`), x.numero ?? '', fecha(x.fecha), x.proveedor ?? '', cifra(x.base), cifra(x.total), cifra(x.pendiente), x.vence && x.pendiente > 0n ? fecha(x.vence) : '', t(`situacionesCompra.${situacionCompra(x)}`)])
    } else if (p.que === 'contactos') {
      filas.push([t('contactos.razonSocial'), t('contactos.nif'), t('contactos.municipio'), t('empresa.email'), t('empresa.telefono'), t('contactos.pendiente')])
      const r = await listarContactos(c, { q: p.q, uso: p.uso === 'cliente' || p.uso === 'proveedor' ? p.uso : undefined }, TOPE)
      for (const x of r.filas) filas.push([x.razonSocial, x.nif ?? '', x.municipio ?? '', x.email ?? '', x.telefono ?? '', cifra(x.pendiente)])
    } else if (p.que === 'productos') {
      filas.push([t('productos.referencia'), t('productos.nombre'), t('productos.tipo'), t('productos.precio')])
      const r = await listarProductos(c, { q: p.q, tipo: p.tipo === 'producto' || p.tipo === 'servicio' ? p.tipo : undefined }, TOPE)
      for (const x of r.filas) filas.push([x.referencia ?? '', x.nombre, t(`tiposProducto.${x.tipo}`), numero(x.precio, 2).replace(/\./g, '')])
    } else if (p.que === 'asientos') {
      filas.push([t('ventas.codigo'), t('contabilidad.fecha'), t('contabilidad.concepto'), t('contabilidad.cuenta'), t('cuentas.nombre'), t('contabilidad.debe'), t('contabilidad.haber')])
      const r = await listarAsientos(c, rango, TOPE)
      for (const a of r.filas.reverse()) for (const x of a.apuntes) filas.push([String(a.numero), fecha(a.fecha), a.concepto, x.cuenta, x.nombre, cifra(x.debe), cifra(x.haber)])
    } else return new Response(null, { status: 404 })
  } catch (e) {
    if (e instanceof SinPermiso) return new Response(null, { status: 404 })
    throw e
  }
  return new Response(`\uFEFF${filas.map((x) => x.map(celda).join(';')).join('\r\n')}\r\n`, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${p.que}-${hoy()}.csv"`, 'Cache-Control': 'private, no-store' },
  })
}
