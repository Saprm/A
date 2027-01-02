import { situacionCompra } from '@/modulos/compras/calculo'
import { listarGastos } from '@/modulos/compras/servicio'
import { CLASES_COMPRA, SITUACIONES_COMPRA } from '@/modulos/compras/tipos'
import { listarContactos } from '@/modulos/contactos/servicio'
import { listarAsientos } from '@/modulos/contabilidad/servicio'
import { importe, numero } from '@/modulos/dinero/calculo'
import { esFecha, fecha, hoy } from '@/modulos/dinero/fechas'
import { porTrimestre, sumarFilas } from '@/modulos/libros/calculo'
import { libroBienes, libroGastos, libroIngresos, libroProvisiones } from '@/modulos/libros/servicio'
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
  const filas: string[][] = [], pedido = Number(p.anio), anio = Number.isInteger(pedido) && pedido >= 2000 && pedido <= 2100 ? pedido : Number(hoy().slice(0, 4))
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
    } else if (p.que === 'libro-ingresos' || p.que === 'libro-gastos') {
      const gasto = p.que === 'libro-gastos', r = await (gasto ? libroGastos : libroIngresos)(c, anio)
      filas.push([t(gasto ? 'libros.registro' : 'libros.numero'), ...(gasto ? [t('libros.factura')] : []), t('libros.fecha'), t('libros.operacion'), t(gasto ? 'libros.proveedor' : 'libros.de'), t('libros.nif'), t('libros.concepto'), t('libros.detalle'), t('libros.base'), t('libros.tipoIva'), t('libros.iva'), ...(gasto ? [] : [t('libros.recargo')]), t('libros.tipoRetencion'), t('libros.retencion'), t(gasto ? 'libros.gasto' : 'libros.ingreso')])
      for (const x of r) filas.push([x.numero, ...(gasto ? [x.suyo ?? ''] : []), fecha(x.fecha), x.fechaOperacion ? fecha(x.fechaOperacion) : '', x.nombre ?? '', x.nif ?? '', t(`conceptosLibro.${x.concepto}`), x.detalle, cifra(x.base), x.pct === null ? '' : numero(x.pct), cifra(x.cuota), ...(gasto ? [] : [cifra(x.recargo)]), x.retencionPct === null ? '' : numero(x.retencionPct), cifra(x.retencion), cifra(x.importe)])
      for (const [i, s] of [...porTrimestre(r), sumarFilas(r)].entries()) filas.push([i < 4 ? t('libros.trimestre', { n: i + 1 }) : t('libros.anual', { anio }), ...(gasto ? [''] : []), '', '', '', '', '', '', cifra(s.base), '', cifra(s.cuota), ...(gasto ? [] : [cifra(s.recargo)]), '', cifra(s.retencion), cifra(s.importe)])
    } else if (p.que === 'libro-bienes') {
      filas.push([t('libros.bien'), t('libros.factura'), t('libros.proveedor'), t('libros.nif'), t('libros.comprado'), t('libros.enMarcha'), t('libros.valor'), t('libros.amortizable'), t('libros.metodo'), t('libros.porcentaje'), t('libros.cuota'), t('libros.acumulada'), t('libros.baja')])
      for (const x of await libroBienes(c, anio)) filas.push([x.nombre, x.factura ?? '', x.proveedor ?? '', x.nif ?? '', fecha(x.fechaCompra), fecha(x.inicio), cifra(x.valor), cifra(x.amortizable), t('libros.lineal'), numero(Number(x.porcentaje).toFixed(2)), cifra(x.cuota), cifra(x.acumulada), x.bajaFecha ? `${t(x.bajaMotivo === 'venta' ? 'libros.bajaVenta' : 'libros.bajaBaja', { fecha: fecha(x.bajaFecha) })}${x.bajaFactura ? `, ${x.bajaFactura}` : ''}` : ''])
    } else if (p.que === 'libro-provisiones') {
      filas.push([t('libros.numero'), t('libros.clase'), t('libros.fecha'), t('libros.importe'), t('libros.aQuien'), t('libros.nif'), t('libros.concepto'), t('libros.factura')])
      for (const [i, x] of (await libroProvisiones(c, anio)).entries()) filas.push([String(i + 1), t(`libros.${x.clase}`), fecha(x.fecha), cifra(x.importe), x.nombre ?? '', x.nif ?? '', x.concepto, x.factura ?? ''])
    } else return new Response(null, { status: 404 })
  } catch (e) {
    if (e instanceof SinPermiso) return new Response(null, { status: 404 })
    throw e
  }
  return new Response(`\uFEFF${filas.map((x) => x.map(celda).join(';')).join('\r\n')}\r\n`, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${p.que}-${p.que!.startsWith('libro-') ? anio : hoy()}.csv"`, 'Cache-Control': 'private, no-store' },
  })
}
