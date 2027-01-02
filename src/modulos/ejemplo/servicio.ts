import { sql } from 'drizzle-orm'
import { esquemaActivo } from '@/modulos/activos/esquema'
import { guardarActivo } from '@/modulos/activos/servicio'
import { crearGrupo, listarGrupos } from '@/modulos/etiquetas/servicio'
import { esquemaPrestamo } from '@/modulos/prestamos/esquema'
import { crearPrestamo, obtenerPrestamo, pagarCuota } from '@/modulos/prestamos/servicio'
import type { Contexto, ContextoUsuario } from '@/db/conexion'
import { esquemaGasto, type EntradaGasto } from '@/modulos/compras/esquema'
import { confirmarGasto, guardarGasto } from '@/modulos/compras/servicio'
import { guardarTarjeta } from '@/modulos/compras/tarjetas'
import { esquemaAsiento } from '@/modulos/contabilidad/esquema'
import { guardarManual } from '@/modulos/contabilidad/manuales'
import { esquemaDesplazamiento } from '@/modulos/desplazamientos/esquema'
import { guardarDesplazamiento } from '@/modulos/desplazamientos/servicio'
import { guardarEmpleado } from '@/modulos/empleados/servicio'
import { cuotaDesde } from '@/modulos/previos/tipos'
import { repetirGasto } from '@/modulos/recurrentes/servicio'
import { borrarDocumentos } from '@/modulos/escaner/servicio'
import { crearContacto } from '@/modulos/contactos/servicio'
import type { DatosContacto } from '@/modulos/contactos/esquema'
import { esquemaProvision } from '@/modulos/libros/esquema'
import { guardarProvision } from '@/modulos/libros/servicio'
import { diasEntre, finMes, hoy, sumarDias, sumarMeses } from '@/modulos/dinero/fechas'
import { crearEmpresa } from '@/modulos/empresas/servicio'
import { controlSociedadCuadra } from '@/modulos/nif/calculo'
import { SinPermiso } from '@/modulos/permisos/calculo'
import { conPermiso } from '@/modulos/permisos/servicio'
import { esquemaPrevio } from '@/modulos/previos/esquema'
import { convertir, generarCuotas, guardarPrevio, obtenerPrevio, terminarPrevio } from '@/modulos/previos/servicio'
import { crearProducto } from '@/modulos/productos/servicio'
import { guardarTarifa, ponerPrecio } from '@/modulos/tarifas/servicio'
import { esquemaBorrador } from '@/modulos/ventas/esquema'
import { borrarArchivos } from '@/modulos/contactos/ficha'
import { borrarPdfs } from '@/modulos/ventas/pdf'
import { crearRectificativa, emitirFactura, guardarBorrador, listarSeries, obtenerFactura, registrarCobro } from '@/modulos/ventas/servicio'

/** NIF inventado, con su control bien calculado para que el programa no avise. */
const nif = (raiz: string) => raiz + [...'0123456789'].find((d) => controlSociedadCuadra(raiz + d))!

const domicilio = (direccion: string, codigoPostal: string, municipio: string, provincia = municipio) => ({ direccion, codigoPostal, municipio, provincia })

const CLIENTES = [
  { razonSocial: 'Bar La Marina SL', nif: nif('B0000001'), tipo: 'empresa', dias: 30, ...domicilio('Paseo del Puerto 12', '46024', 'Valencia'), etiquetas: ['hostelería'] },
  { razonSocial: 'Hotel Mirador SA', nif: nif('A0000002'), tipo: 'empresa', dias: 60, ...domicilio('Avenida del Mar 3', '03001', 'Alicante'), etiquetas: ['hostelería', 'mayorista'] },
  { razonSocial: 'Lucía Ferrer Pons', nif: '00000000T', tipo: 'autonomo', dias: 0, ...domicilio('Calle Colón 45', '46004', 'Valencia'), etiquetas: [] },
  { razonSocial: 'Tostadores del Turia SL', nif: nif('B0000003'), tipo: 'empresa', dias: 15, ...domicilio('Polígono Norte, nave 8', '46980', 'Paterna', 'Valencia'), etiquetas: ['mayorista'] },
  { razonSocial: 'Cafés do Porto Lda', nif: 'PT500000000', pais: 'PT', tipo: 'empresa', dias: 30, ...domicilio('Rua das Flores 21', '4050-262', 'Oporto', ''), etiquetas: ['mayorista'] },
] as const

const PRODUCTOS = [
  { tipo: 'producto', nombre: 'Café de Colombia, 1 kg', referencia: 'CAF-01', precio: '18.5', iva: 'iva10' },
  { tipo: 'producto', nombre: 'Molinillo eléctrico', referencia: 'MOL-02', precio: '89.9', iva: 'iva21' },
  { tipo: 'producto', nombre: 'Caja de 100 filtros', referencia: 'FIL-03', precio: '6.25', iva: 'iva21' },
  { tipo: 'servicio', nombre: 'Revisión de cafetera', referencia: 'REV-01', precio: '45', iva: 'iva21' },
  { tipo: 'servicio', nombre: 'Curso de barista, 4 horas', referencia: 'CUR-01', precio: '160', iva: 'iva21' },
] as const

/** Hace cuántos días, cliente, líneas (producto y cantidad) y cobros (parte del total en %, a los cuántos días, dónde). */
const FACTURAS: [number, number, [number, string][], [number, number, 'banco' | 'caja'][]][] = [
  [74, 0, [[0, '12'], [2, '4']], [[100, 28, 'banco']]],
  [66, 1, [[0, '40'], [1, '2']], [[50, 30, 'banco'], [50, 58, 'banco']]],
  [58, 2, [[3, '1']], [[100, 0, 'caja']]],
  [51, 0, [[0, '10'], [3, '2']], [[40, 20, 'banco']]],
  [43, 3, [[4, '2'], [2, '10']], [[100, 14, 'banco']]],
  [36, 0, [[0, '15']], []],
  [29, 1, [[0, '35'], [4, '1']], []],
  [22, 3, [[1, '3']], [[100, 12, 'banco']]],
  [15, 2, [[4, '1'], [0, '2']], [[100, 2, 'caja']]],
  [9, 0, [[0, '14'], [2, '6']], [[50, 5, 'banco']]],
  [3, 3, [[3, '4'], [1, '1']], []],
]

const PROVEEDORES = [
  { razonSocial: 'Vicente Ortolá Mas', nif: '00000001R', tipo: 'autonomo', dias: 0, ...domicilio('Calle Sagunto 90', '46009', 'Valencia'), etiquetas: ['local'] },
  { razonSocial: 'Café Verde Importaciones SL', nif: nif('B0000004'), tipo: 'empresa', dias: 30, ...domicilio('Muelle de Poniente 4', '46024', 'Valencia'), etiquetas: ['género'] },
  { razonSocial: 'Energía Turia SA', nif: nif('A0000005'), tipo: 'empresa', dias: 15, ...domicilio('Avenida de Aragón 30', '46021', 'Valencia'), etiquetas: [] },
  { razonSocial: 'Taller Hermanos Gil SL', nif: nif('B0000006'), tipo: 'empresa', dias: 0, ...domicilio('Camino Viejo 17', '46980', 'Paterna', 'Valencia'), etiquetas: [] },
  { razonSocial: 'Röstmaschinen GmbH', nif: 'DE000000000', pais: 'DE', tipo: 'empresa', dias: 30, ...domicilio('Hafenstrasse 5', '20457', 'Hamburgo', ''), etiquetas: [] },
] as const

/** Importes en euros, como se escriben. `hace` y `vence`, en días. */
type GastoEjemplo = { hace: number; /** Parte de cada etiqueta, en tanto por ciento: la tienda e internet. */ canal?: [string, string?]; proveedor: number | null; numero?: string; cuenta: string; base: string; iva: string; cuota: string; total: string; vence?: number; retencion?: string; deducible?: string; concepto?: string; pagado?: 'banco' | 'caja' | 'empleado' | 'tarjeta'; repite?: boolean; mas?: Partial<Pick<EntradaGasto, 'clase' | 'conDatos' | 'regimen'>>; borrador?: boolean }
const alquiler = (hace: number, n: number, pagado?: 'banco'): GastoEjemplo => ({ hace, proveedor: 0, numero: `AL-${n}`, cuenta: '62100000', canal: ['100'], concepto: 'Alquiler de la tienda', base: '800', iva: 'iva21', cuota: '168', retencion: '152', total: '816', pagado })
const GASTOS: GastoEjemplo[] = [
  { hace: 69, proveedor: 3, numero: 'V-118', cuenta: '21800000', concepto: 'Furgoneta de reparto', base: '6000', iva: 'iva21', cuota: '1260', deducible: '50', total: '7260', pagado: 'banco' },
  alquiler(62, 1, 'banco'), alquiler(32, 2, 'banco'),
  { hace: 45, proveedor: 1, numero: '2231', cuenta: '60000000', concepto: 'Café verde, 120 kg', base: '960', iva: 'iva10', cuota: '96', total: '1056', vence: 30 },
  { hace: 30, proveedor: 2, numero: 'E-88120', cuenta: '62800000', canal: ['70', '30'], concepto: 'Luz de la tienda', base: '142,30', iva: 'iva21', cuota: '29,88', total: '172,18', pagado: 'banco' },
  { hace: 20, proveedor: 3, numero: '514', cuenta: '62200000', concepto: 'Revisión de la furgoneta', base: '180', iva: 'iva21', cuota: '37,80', total: '217,80', deducible: '50', pagado: 'tarjeta' },
  { hace: 12, proveedor: 4, numero: 'R-2210', cuenta: '21300000', concepto: 'Tostadora', base: '2400', iva: 'iva21', cuota: '', total: '2400', vence: 30, mas: { regimen: 'intracomunitaria' } },
  { hace: 6, proveedor: null, cuenta: '62900000', concepto: 'Papelería', base: '18,40', iva: 'exenta20', cuota: '', total: '18,40', pagado: 'caja', mas: { clase: 'tique', conDatos: false } },
  { hace: 4, proveedor: null, cuenta: '62900000', concepto: 'Bolsas de papel', base: '24,60', iva: 'exenta20', cuota: '', total: '24,60', pagado: 'empleado', mas: { clase: 'tique', conDatos: false } },
  { ...alquiler(2, 3), repite: true },
  { hace: 1, proveedor: 2, numero: 'E-90417', cuenta: '62800000', concepto: 'Luz de la tienda', base: '138,75', iva: 'iva21', cuota: '29,14', total: '167,89', vence: 15, borrador: true },
]

const CONTACTO = { pais: 'ES', recargo: false, nombreComercial: null, email: null, telefono: null, formaPago: 'transferencia', iban: null, retencion: null, notas: null, tarifaId: null } as const
/** Meses enteros desde enero del año pasado hasta el último que acaba antes de ese día. */
const mesesHasta = (limite: string) => { const r: string[] = []; for (let m = `${Number(hoy().slice(0, 4)) - 1}-01-01`; finMes(m) < limite; m = sumarMeses(m, 1)) r.push(m.slice(0, 7)); return r }

/** Los del año pasado en la sociedad: hasta que empiezan las facturas de los últimos meses. */
export const mesesDeAntes = (dia = hoy()) => mesesHasta(sumarDias(dia, -FACTURAS[0]![0]))

/** Una diseñadora autónoma, con retención en sus facturas y contabilidad simplificada. */
export async function crearEjemploAutonomo(u: ContextoUsuario): Promise<string> {
  const empresaId = await crearEmpresa(u, { tipo: 'autonomo', razonSocial: 'Nora Vidal Soler (ejemplo)', nombreComercial: 'Estudio Nora Vidal (ejemplo)', nif: '00000002W', ...domicilio('Calle de Sueca 14', '46006', 'Valencia'), email: 'hola@noravidal.example', telefono: '600 000 001' }, { esEjemplo: true, modo: 'simplificada' })
  const c: Contexto = { ...u, empresaId }, dia = hoy(), series = await listarSeries(c), serieId = series.find((s) => s.clase === 'factura')!.id, meses = mesesHasta(sumarDias(dia, 1))
  const persona = (x: (typeof CLIENTES)[number] | (typeof PROVEEDORES)[number], esCliente: boolean) => { const { dias, ...datos } = x; return crearContacto(c, { ...CONTACTO, ...datos, etiquetas: [], diasVencimiento: dias, esCliente, esProveedor: !esCliente } satisfies DatosContacto) }
  const clientes = [await persona(CLIENTES[0], true), await persona(CLIENTES[1], true), await persona(CLIENTES[3], true)], gestora = await persona(PROVEEDORES[0], false), tienda = await persona(PROVEEDORES[3], false)
  const factura = async (fecha: string, cliente: number, concepto: string, precio: string, cobrada: boolean, suplido?: string) => {
    const id = await guardarBorrador(c, null, esquemaBorrador.parse({ contactoId: clientes[cliente], serieId, fecha, fechaOperacion: null, descuento: '0', preciosConIva: false, retencion: 'irpf15', formaPago: 'transferencia', plazos: [{ dias: 15, pct: '100' }], notas: '',
      lineas: [{ productoId: null, tipo: 'servicio', concepto, cantidad: '1', precio, descuento: '0', iva: 'iva21' }, ...(suplido ? [{ productoId: null, tipo: 'suplido', concepto: 'Tasa de registro de la marca, pagada a la Oficina de Patentes', cantidad: '1', precio: suplido, descuento: '0', iva: 'exenta20' }] : [])] }))
    await emitirFactura(c, id)
    if (cobrada) await registrarCobro(c, id, { fecha: sumarDias(fecha, 12), importe: (await obtenerFactura(c, id))!.pendiente, medio: 'banco' })
  }
  const gasto = async (fecha: string, proveedor: string | null, numero: string, l: { cuenta: string; concepto: string; base: string; iva: string; cuota: string; deduciblePct?: string }, total: string, retencion = '') => {
    const id = await guardarGasto(c, null, esquemaGasto.parse({ clase: proveedor ? 'factura' : 'tique', contactoId: proveedor, numero, fecha, vence: proveedor ? fecha : null, regimen: 'nacional', conDatos: !!proveedor, retencion: retencion ? 'irpf15' : null, cuotaRetencion: retencion, total, pagadoMedio: 'banco', pagadoFecha: fecha, empleadoId: null, tarjetaId: null, noDuplicado: true, notas: '', lineas: [{ deduciblePct: '100', ...l }] } satisfies EntradaGasto))
    await confirmarGasto(c, id)
    return id
  }
  const trabajos = ['Diseño de la carta', 'Imagen de la temporada', 'Etiquetas de producto', 'Fotografías para la web'], precios = ['900', '1450', '680', '1200']
  for (const [i, m] of meses.entries()) {
    const fecha = `${m}-10`, ultimo = sumarDias(fecha, 12) > dia
    await factura(fecha, i % 3, trabajos[i % 4]!, precios[i % 4]!, !ultimo, i === 4 ? '127,88' : undefined)
    await gasto(finMes(`${m}-01`), null, '', { cuenta: '64200001', concepto: 'Cuota de autónomos', base: '294', iva: 'exenta20', cuota: '' }, '294')
    await gasto(`${m}-05`, gestora, `G-${i + 1}`, { cuenta: '62300000', concepto: 'Gestoría del mes', base: '60', iva: 'iva21', cuota: '12,60' }, '63,60', '9')
    if (i % 3 === 1) await gasto(`${m}-18`, null, '', { cuenta: '62900000', concepto: 'Viaje en tren a ver a un cliente', base: '46,20', iva: 'exenta20', cuota: '' }, '46,20')
  }
  const ordenador = `${meses[1]}-20`, compraId = await gasto(ordenador, tienda, 'V-2044', { cuenta: '21700000', concepto: 'Ordenador portátil', base: '1400', iva: 'iva21', cuota: '294' }, '1694')
  await guardarActivo(c, null, esquemaActivo.parse({ nombre: 'Ordenador portátil', tipo: 'informatica', valor: '1400', fechaCompra: ordenador, inicio: ordenador, vida: '4', compraId, cuenta: '21700000' }))
  await guardarProvision(c, null, esquemaProvision.parse({ contactoId: clientes[1], fecha: `${meses[4]}-02`, importe: '127,88', concepto: 'Adelanto para la tasa de registro de la marca', factura: '' }))
  return empresaId
}

/** Empresa de ejemplo. Se hace con los mismos servicios que usa la web, así que está cuadrada de verdad. */
export async function crearEjemplo(u: ContextoUsuario): Promise<string> {
  const empresaId = await crearEmpresa(u, {
    tipo: 'sl', razonSocial: 'Cafés Levante SL (ejemplo)', nombreComercial: null, nif: nif('B0000009'), ...domicilio('Calle de la Paz 7', '46003', 'Valencia'), email: 'hola@cafeslevante.example', telefono: '600 000 000',
  }, { esEjemplo: true })
  const c: Contexto = { ...u, empresaId }
  const dia = hoy()
  const serieId = (await listarSeries(c)).find((s) => s.clase === 'factura')!.id
  const clientes: string[] = [], productos: string[] = []
  const mayorista = await guardarTarifa(c, null, { nombre: 'Mayorista', descuento: '5' })
  for (const { dias, etiquetas, ...x } of CLIENTES) {
    clientes.push(await crearContacto(c, { pais: 'ES', recargo: false, ...x, etiquetas: [...etiquetas], diasVencimiento: dias, esCliente: true, esProveedor: false, nombreComercial: null, email: null, telefono: null, formaPago: 'transferencia', iban: null, retencion: null, notas: null, tarifaId: dias === 60 ? mayorista : null } satisfies DatosContacto))
  }
  for (const p of PRODUCTOS) productos.push(await crearProducto(c, { ...p, descripcion: null }))
  await ponerPrecio(c, mayorista, { productoId: productos[0]!, precio: '16.9' })
  const borrador = (cliente: number, fecha: string, lineas: [number, string][]) => guardarBorrador(c, null, esquemaBorrador.parse({
    contactoId: clientes[cliente], serieId, fecha, fechaOperacion: null, descuento: '0', preciosConIva: false, retencion: null, formaPago: 'transferencia', plazos: [{ dias: CLIENTES[cliente]!.dias, pct: '100' }], notas: '',
    lineas: lineas.map(([p, cantidad]) => ({ productoId: productos[p], tipo: PRODUCTOS[p]!.tipo, concepto: PRODUCTOS[p]!.nombre, cantidad, precio: PRODUCTOS[p]!.precio, descuento: '0', iva: PRODUCTOS[p]!.iva })),
  }))
  // El año pasado, mes a mes, para tener un año entero que cerrar
  const meses = mesesDeAntes(dia)
  for (const [i, m] of meses.entries()) {
    const id = await borrador(i % 2 ? 3 : 0, `${m}-08`, [[0, String(84 + (i % 4) * 6)], [3, '2']])
    await emitirFactura(c, id)
    await registrarCobro(c, id, { fecha: `${m}-25`, importe: (await obtenerFactura(c, id))!.total, medio: 'banco' })
  }
  for (const [hace, cliente, lineas, cobros] of FACTURAS) {
    const fecha = sumarDias(dia, -hace)
    const id = await borrador(cliente, fecha, lineas)
    await emitirFactura(c, id)
    for (const [i, [parte, dias, medio]] of cobros.entries()) {
      const f = (await obtenerFactura(c, id))!
      const ultimo = i === cobros.length - 1 && cobros.reduce((s, x) => s + x[0], 0) === 100
      await registrarCobro(c, id, { fecha: sumarDias(fecha, dias), importe: ultimo ? f.pendiente : (f.total * BigInt(parte)) / 100n, medio })
    }
  }
  await borrador(1, dia, [[0, '30']])
  // Una venta a Portugal, dos tiques y una devolución de algo ya cobrado
  const serieTiques = (await listarSeries(c)).find((s) => s.clase === 'simplificada')!.id
  const suelta = async (d: { clase: 'factura' | 'simplificada'; cliente: number | null; hace: number; iva?: string; lineas: [number, string][] }) => {
    const id = await guardarBorrador(c, null, esquemaBorrador.parse({
      clase: d.clase, contactoId: d.cliente === null ? null : clientes[d.cliente], serieId: d.clase === 'factura' ? serieId : serieTiques, fecha: sumarDias(dia, -d.hace), fechaOperacion: null, descuento: '0', preciosConIva: false, retencion: null,
      formaPago: d.clase === 'factura' ? 'transferencia' : 'tarjeta', plazos: [{ dias: d.cliente === null ? 0 : CLIENTES[d.cliente]!.dias, pct: '100' }], notas: '',
      lineas: d.lineas.map(([p, cantidad]) => ({ productoId: productos[p], tipo: PRODUCTOS[p]!.tipo, concepto: PRODUCTOS[p]!.nombre, cantidad, precio: PRODUCTOS[p]!.precio, descuento: '0', iva: d.iva ?? PRODUCTOS[p]!.iva })),
    }))
    await emitirFactura(c, id)
    return id
  }
  await suelta({ clase: 'factura', cliente: 4, hace: 2, iva: 'ue_bienes', lineas: [[0, '60']] })
  for (const [hace, linea] of [[2, [2, '3']], [1, [0, '1']]] as [number, [number, string]][]) {
    const id = await suelta({ clase: 'simplificada', cliente: null, hace, lineas: [linea] })
    await registrarCobro(c, id, { fecha: sumarDias(dia, -hace), importe: (await obtenerFactura(c, id))!.total, medio: 'caja' })
  }
  const vendida = await suelta({ clase: 'factura', cliente: 3, hace: 1, lineas: [[1, '2']] })
  await registrarCobro(c, vendida, { fecha: dia, importe: (await obtenerFactura(c, vendida))!.total, medio: 'banco' })
  const devuelta = await crearRectificativa(c, vendida, { motivo: 'devolucion', porcentaje: null })
  const v = (await obtenerFactura(c, devuelta))!
  await guardarBorrador(c, devuelta, esquemaBorrador.parse({ ...v, clase: undefined, notas: '', lineas: [{ ...v.lineas[0]!, cantidad: '-1' }] }))
  await emitirFactura(c, devuelta)
  // Un presupuesto en marcha: aceptado, con su pedido y una primera entrega. Y otro esperando respuesta
  const seriePresupuestos = (await listarSeries(c)).find((s) => s.clase === 'presupuesto')!.id
  const presupuesto = async (cliente: number, hace: number, lineas: [number, string][]) => {
    const id = await guardarPrevio(c, null, esquemaPrevio.parse({
      clase: 'presupuesto', contactoId: clientes[cliente], serieId: seriePresupuestos, fecha: sumarDias(dia, -hace), fechaLimite: sumarDias(dia, 30 - hace), descuento: '0', preciosConIva: false, retencion: null, formaPago: 'transferencia', plazos: [{ dias: CLIENTES[cliente]!.dias, pct: '100' }], notas: '',
      lineas: lineas.map(([p, cantidad]) => ({ productoId: productos[p], tipo: PRODUCTOS[p]!.tipo, concepto: PRODUCTOS[p]!.nombre, cantidad, precio: PRODUCTOS[p]!.precio, descuento: '0', iva: PRODUCTOS[p]!.iva })),
    }))
    await terminarPrevio(c, id)
    return id
  }
  await presupuesto(2, 4, [[4, '3']])
  const pedido = (await convertir(c, [await presupuesto(1, 8, [[0, '50'], [2, '10']])], 'pedido')).id
  await terminarPrevio(c, pedido)
  const albaran = (await convertir(c, [pedido], 'albaran')).id
  const entrega = (await obtenerPrevio(c, albaran))!
  await guardarPrevio(c, albaran, esquemaPrevio.parse({ ...entrega, notas: '', lineas: [{ ...entrega.lineas[0]!, cantidad: '20', origenId: entrega.lineas[0]!.origenId! }] }))
  await terminarPrevio(c, albaran)
  // Un mantenimiento mensual: su factura de hoy queda preparada
  const contrato = await guardarPrevio(c, null, esquemaPrevio.parse({
    clase: 'contrato', contactoId: clientes[0], serieId: (await listarSeries(c)).find((s) => s.clase === 'contrato')!.id, fecha: dia, fechaLimite: sumarDias(dia, 364), cadaMeses: 1, descuento: '0', preciosConIva: false, retencion: null, formaPago: 'domiciliacion', plazos: [{ dias: 0, pct: '100' }], notas: '',
    lineas: [{ productoId: productos[3], tipo: 'servicio', concepto: 'Mantenimiento de la cafetera', cantidad: '1', precio: '45', descuento: '0', iva: 'iva21' }],
  }))
  await terminarPrevio(c, contrato)
  await generarCuotas(c)
  // Lo que compra: alquiler con retención, género, luz, un coche a medias, una máquina de Alemania y un tique
  const proveedores: string[] = []
  for (const { dias, etiquetas, ...x } of PROVEEDORES) {
    proveedores.push(await crearContacto(c, { pais: 'ES', recargo: false, ...x, etiquetas: [...etiquetas], diasVencimiento: dias, esCliente: false, esProveedor: true, nombreComercial: null, email: null, telefono: null, formaPago: 'transferencia', iban: null, retencion: null, notas: null, tarifaId: null } satisfies DatosContacto))
  }
  const lucia = await guardarEmpleado(c, null, { nombre: 'Lucía Prieto', tipo: 'empleado' })
  const tarjeta = await guardarTarjeta(c, null, { nombre: 'Visa de la tienda' })
  // Lo que no sale de ninguna factura: el dinero con el que se empezó y una comisión del banco
  const aMano = (hace: number, concepto: string, debe: string, haber: string, importe: string) => guardarManual(c, null, esquemaAsiento.parse({ fecha: sumarDias(dia, -hace), concepto, apuntes: [{ cuenta: debe, debe: importe, haber: '' }, { cuenta: haber, debe: '', haber: importe }] }))
  await aMano(diasEntre(`${Number(dia.slice(0, 4)) - 1}-01-02`, dia), 'Los socios ponen el dinero para empezar', '57200000', '10000000', '3000')
  await aMano(33, 'Comisión del banco', '62600000', '57200000', '12')
  // Un préstamo para la furgoneta, con su primera cuota pagada y las demás por apuntar
  const entra = sumarDias(dia, -70), prestamo = await crearPrestamo(c, esquemaPrestamo.parse({ clase: 'prestamo', nombre: 'Préstamo de la furgoneta', importe: '8000', fecha: entra, tipoInteres: '5,5', cuotas: '36', primera: sumarMeses(entra, 1), cada: '1', comision: '40' }))
  const primera = (await obtenerPrestamo(c, prestamo))!.cuotas[0]!
  await pagarCuota(c, prestamo, { fecha: primera.fecha, capital: primera.capital, interes: primera.interes })
  await crearGrupo(c, { nombre: 'Canal', etiquetas: ['Tienda', 'Internet'] })
  const suyas = (await listarGrupos(c))[0]!.etiquetas, canales = ['Tienda', 'Internet'].map((x) => suyas.find((e) => e.nombre === x)!.id)
  const delAnio = meses.flatMap((m, i): (GastoEjemplo & { fecha: string })[] => [
    { ...alquiler(0, 0, 'banco'), numero: `AL-A${i + 1}`, fecha: `${m}-03` }, { hace: 0, fecha: `${m}-15`, proveedor: 1, numero: `20${i + 10}`, cuenta: '60000000', concepto: 'Café verde, 60 kg', base: '480', iva: 'iva10', cuota: '48', total: '528', vence: 30, pagado: 'banco' },
  ])
  for (const g of [...delAnio, ...GASTOS] as (GastoEjemplo & { fecha?: string })[]) {
    const fecha = g.fecha ?? sumarDias(dia, -g.hace)
    const id = await guardarGasto(c, null, esquemaGasto.parse({
      clase: 'factura', contactoId: g.proveedor === null ? null : proveedores[g.proveedor]!, numero: g.numero ?? '', fecha, vence: g.mas?.clase === 'tique' ? null : sumarDias(fecha, g.vence ?? 5), regimen: 'nacional', conDatos: true, retencion: g.retencion ? 'irpf19' : null, cuotaRetencion: g.retencion ?? '',
      total: g.total, pagadoMedio: g.pagado ?? null, pagadoFecha: g.pagado ? fecha : null, empleadoId: g.pagado === 'empleado' ? lucia : null, tarjetaId: g.pagado === 'tarjeta' ? tarjeta : null, noDuplicado: false, notas: '', lineas: [{ concepto: g.concepto ?? '', cuenta: g.cuenta, base: g.base, iva: g.iva, cuota: g.cuota, deduciblePct: g.deducible ?? '100', reparto: (g.canal ?? []).map((pct, i) => ({ etiqueta: canales[i]!, pct: pct! })) }], ...g.mas,
    } satisfies EntradaGasto))
    if (!g.borrador) await confirmarGasto(c, id)
    if (g.cuenta === '21800000') await guardarActivo(c, null, esquemaActivo.parse({ nombre: g.concepto, tipo: 'vehiculo', valor: '6630', fechaCompra: fecha, inicio: fecha, vida: '8', compraId: id, cuenta: g.cuenta }))
    if (g.repite) { const proxima = cuotaDesde(fecha, 1, sumarDias(dia, 1)); await repetirGasto(c, id, { cadaMeses: 1, proxima, hasta: null }) }
  }
  await confirmarGasto(c, await guardarDesplazamiento(c, null, esquemaDesplazamiento.parse({
    empleadoId: lucia, noDuplicado: false, notas: '', tramos: [
      { tipo: 'km', fecha: sumarDias(dia, -3), lugar: 'Ida y vuelta al tostadero', motivo: 'Recoger un pedido', cantidad: '84', precio: '0,26', noche: false, extranjero: false },
      { tipo: 'dieta', fecha: sumarDias(dia, -3), lugar: 'Tostadero', motivo: 'Recoger un pedido', cantidad: '1', precio: '18', noche: false, extranjero: false },
    ],
  })))
  return empresaId
}

/** Solo una empresa marcada como ejemplo, y solo quien la administra. La base de datos lo comprueba otra vez. */
export async function borrarEjemplo(c: Contexto) {
  await conPermiso(c, 'ajustes', 'cambiar', async (tx) => {
    const { rows } = await tx.execute<{ si: boolean }>(sql`select es_ejemplo as si from empresas where id = ${c.empresaId}`)
    if (!rows[0]?.si) throw new SinPermiso()
    await tx.execute(sql`select borrar_ejemplo(${c.empresaId})`)
  })
  await borrarPdfs(c.empresaId)
  await borrarArchivos(c.empresaId)
  await borrarDocumentos(c.empresaId)
}
