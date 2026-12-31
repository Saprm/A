import { sql } from 'drizzle-orm'
import type { Contexto, ContextoUsuario } from '@/db/conexion'
import { crearContacto } from '@/modulos/contactos/servicio'
import type { DatosContacto } from '@/modulos/contactos/esquema'
import { hoy, sumarDias } from '@/modulos/dinero/fechas'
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
}
