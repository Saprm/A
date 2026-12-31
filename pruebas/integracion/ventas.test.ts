import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bd, cerrarBd, codigoError, conEmpresa, type Contexto } from '@/db/conexion'
import { apuntes, cobros, contactos, documentosVenta, lineasVenta, registrosFacturacion, usuarios, vencimientos, type Rol } from '@/db/esquema'
import { entorno } from '@/config/entorno'
import { conDueno } from '@/db/migrar'
import { esquemaContacto } from '@/modulos/contactos/esquema'
import { crearContacto, listarContactos, obtenerContacto } from '@/modulos/contactos/servicio'
import { explicar } from '@/modulos/contabilidad/porque'
import { asientosDeDocumento, datosPorque, listarAsientos, listarCuentas, mayor, obtenerAsiento, anadirCuenta } from '@/modulos/contabilidad/servicio'
import { hoy, sumarDias } from '@/modulos/dinero/fechas'
import { crearEmpresa, editarEmpresa } from '@/modulos/empresas/servicio'
import { comprobarCadena, estadoCadena } from '@/modulos/facturacion/servicio'
import { crearProducto, listarProductos } from '@/modulos/productos/servicio'
import { borrarEjemplo, crearEjemplo } from '@/modulos/ejemplo/servicio'
import { borrarPdfs, pdfFactura } from '@/modulos/ventas/pdf'
import { SinPermiso } from '@/modulos/permisos/calculo'
import { anadirMiembro, crearPropietario } from '@/modulos/usuarios/servicio'
import { descuentosDe } from '@/modulos/ventas/textos'
import { esquemaBorrador, type EntradaBorrador } from '@/modulos/ventas/esquema'
import { anularCobro, crearSerie, emitirFactura, guardarBorrador, listarFacturas, listarSeries, obtenerFactura, papeleraFactura, registrarCobro, resumenInicio } from '@/modulos/ventas/servicio'

const datos = (razonSocial: string, nif: string | null = 'B12345674') => ({ tipo: 'sl' as const, razonSocial, nombreComercial: null, nif, direccion: 'Calle Mayor 1', codigoPostal: '28013', municipio: 'Madrid', provincia: 'Madrid', email: null, telefono: null })
const contacto = (razonSocial: string, mas: Record<string, string> = {}) => esquemaContacto.parse({ esCliente: 'on', tipo: 'autonomo', razonSocial, nif: '12345678Z', direccion: 'Calle Menor 2', codigoPostal: '28014', municipio: 'Madrid', provincia: 'Madrid', ...mas })
const codigo = (p: Promise<unknown>) => p.then(() => 'sin error', codigoError)
const HOY = hoy()

let eva: string, c: Contexto, serieId: string, cliente: string
const linea = (cantidad: string, precio: string, iva: string, mas: Partial<EntradaBorrador['lineas'][number]> = {}) => ({ productoId: null, tipo: 'servicio' as const, concepto: 'Trabajo', cantidad, precio, descuento: '0', iva, ...mas })
const borrador = (mas: Partial<EntradaBorrador> = {}, ctx = c) => guardarBorrador(ctx, null, esquemaBorrador.parse({
  contactoId: cliente, serieId, fecha: HOY, fechaOperacion: null, descuento: '0', preciosConIva: false, retencion: null, formaPago: 'transferencia', plazos: [{ dias: 0, pct: '100' }], notas: '', lineas: [linea('1', '100', 'iva21')], ...mas,
}))
const emitida = async (mas: Partial<EntradaBorrador> = {}) => { const id = await borrador(mas); await emitirFactura(c, id); return id }
const conRol = async (empresaId: string, rol: Rol): Promise<Contexto> => {
  const email = `ventas-${rol}@prueba.es`
  await anadirMiembro({ ...c, empresaId }, { nombre: rol, email, rol })
  return { usuarioId: (await bd().select().from(usuarios).where(eq(usuarios.email, email)))[0]!.id, empresaId, origen: 'web' }
}

beforeAll(async () => {
  const [p] = await bd().select().from(usuarios).where(eq(usuarios.esPropietario, true))
  eva = p?.id ?? await crearPropietario({ nombre: 'Eva', email: 'eva@prueba.es', clave: 'una clave larga' })
  c = { usuarioId: eva, empresaId: await crearEmpresa({ usuarioId: eva, origen: 'web' }, datos('Ventas SL')), origen: 'web' }
  serieId = (await listarSeries(c))[0]!.id
  cliente = await crearContacto(c, contacto('Bar Lola'))
})
afterAll(cerrarBd)

describe('de la factura al saldo a cero', () => {
  it('75,31 €: emitir, cobro parcial, cobro final y saldo a cero', async () => {
    const id = await borrador({ lineas: [linea('3', '19,99', 'iva21', { descuento: '10', tipo: 'producto' }), linea('2', '4,55', 'iva10', { tipo: 'producto' })] })
    expect((await obtenerFactura(c, id))!.codigo).toBeNull()
    expect(await emitirFactura(c, id)).toEqual({ codigo: `F${HOY.slice(2, 4)}-0001` })
    expect(await obtenerFactura(c, id)).toMatchObject({ total: 7531n, pendiente: 7531n, faltas: [], emisor: { razonSocial: 'Ventas SL' }, cliente: { nif: '12345678Z' } })
    await expect(registrarCobro(c, id, { fecha: HOY, importe: 7532n, medio: 'banco' })).rejects.toThrow('75,31')
    expect(await registrarCobro(c, id, { fecha: HOY, importe: 2531n, medio: 'caja' })).toEqual({ pendiente: 5000n })
    expect(await registrarCobro(c, id, { fecha: HOY, importe: 5000n, medio: 'banco' })).toEqual({ pendiente: 0n })
    await expect(registrarCobro(c, id, { fecha: HOY, importe: 1n, medio: 'banco' })).rejects.toThrow('cobrada del todo')
    const asientos = await asientosDeDocumento(c, id)
    expect(asientos.map((a) => [a.tipo, a.total])).toEqual([['factura_emitida', 7531n], ['cobro', 2531n], ['cobro', 5000n]])
    expect(asientos[0]!.apuntes.map((a) => [a.cuenta, a.debe, a.haber])).toEqual([['43000001', 7531n, 0n], ['70000000', 0n, 6307n], ['47700000', 0n, 1224n]])
    expect((await mayor(c, '43000001', {}))).toMatchObject({ saldo: 0n, debe: 7531n, haber: 7531n, cuantos: 3 })
  })

  it('servicios de 1.000 € con retención del 15 %', async () => {
    const id = await emitida({ retencion: 'irpf15', lineas: [linea('1', '1000', 'iva21')] })
    const [a] = await asientosDeDocumento(c, id)
    expect(a!.apuntes.map((x) => [x.cuenta, x.debe, x.haber])).toEqual([['43000001', 106000n, 0n], ['47300000', 15000n, 0n], ['70500000', 0n, 100000n], ['47700000', 0n, 21000n]])
    expect((await obtenerAsiento(c, a!.id))!.codigo).toMatch(/-0002$/)
  })

  it('el tipo de descuento se guarda y se explica, y siempre resta de la venta', async () => {
    const id = await emitida({ descuento: '10', tipoDescuento: 'pronto_pago', lineas: [linea('100', '1', 'iva21', { tipo: 'producto', descuento: '3', tipoDescuento: 'rappel' }), linea('1', '3', 'iva21', { tipo: 'producto', tipoDescuento: 'rappel' })] })
    const f = (await obtenerFactura(c, id))!
    expect([f.tipoDescuento, ...f.lineas.map((l) => l.tipoDescuento)]).toEqual(['pronto_pago', 'rappel', null])
    expect(descuentosDe(f)).toEqual([['Antes de descuentos', 10300n], ['Rappel por volumen', -300n], ['Descuento por pronto pago del 10 %', -1000n]])
    const [a] = await asientosDeDocumento(c, id)
    expect(a!.apuntes.map((x) => [x.cuenta, x.debe, x.haber])).toEqual([['43000001', 10890n, 0n], ['70000000', 0n, 9000n], ['47700000', 0n, 1890n]])
    expect(explicar(a!, (await datosPorque(c, [id])).get(id)!).notas.join()).toContain('un descuento de 13,00')
  })

  it('anular un cobro deja su rastro y devuelve lo pendiente', async () => {
    const id = await emitida()
    await registrarCobro(c, id, { fecha: HOY, importe: 12100n, medio: 'banco' })
    const k = (await obtenerFactura(c, id))!.cobros[0]!
    const r = await Promise.allSettled([anularCobro(c, k.id), anularCobro(c, k.id)])
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
    expect((await obtenerFactura(c, id))!.pendiente).toBe(12100n)
    expect((await asientosDeDocumento(c, id)).map((a) => a.tipo)).toEqual(['factura_emitida', 'cobro', 'anulacion_cobro'])
  })
})

describe('lo emitido no se toca', () => {
  it('ni desde el programa ni directamente en la base de datos', async () => {
    const id = await emitida({ plazos: [{ dias: 30, pct: '50' }, { dias: 60, pct: '50' }] })
    await registrarCobro(c, id, { fecha: HOY, importe: 100n, medio: 'banco' })
    await expect(emitirFactura(c, id)).rejects.toThrow('ya está emitida')
    await expect(papeleraFactura(c, id, true)).rejects.toThrow('ya está emitida')
    const en = (fn: Parameters<typeof conEmpresa>[1]) => codigo(conEmpresa(c, fn))
    expect(await en((tx) => tx.update(documentosVenta).set({ total: 1n }).where(eq(documentosVenta.id, id)))).toBe('CU003')
    expect(await en((tx) => tx.update(lineasVenta).set({ concepto: 'Otro' }).where(eq(lineasVenta.documentoId, id)))).toBe('CU003')
    expect(await en((tx) => tx.delete(lineasVenta).where(eq(lineasVenta.documentoId, id)))).toBe('CU003')
    expect(await en((tx) => tx.insert(vencimientos).values({ empresaId: c.empresaId, documentoId: id, orden: 9, fecha: HOY, importe: 1n }))).toBe('CU003')
    expect(await en((tx) => tx.update(cobros).set({ importe: 5n }).where(eq(cobros.documentoId, id)))).toBe('CU003')
    expect(await en((tx) => tx.execute(sql`update apuntes set debe = 1 where empresa_id = ${c.empresaId}`))).toBe('42501')
    expect(await en((tx) => tx.execute(sql`delete from registros_facturacion`))).toBe('42501')
    // Ni siquiera el dueño de la base de datos, y tampoco fingiendo que borra un ejemplo
    await conDueno(entorno.bdDueno, async (p) => {
      for (const q of [`update documentos_venta set total = 1 where id = '${id}'`, 'delete from asientos', 'update apuntes set haber = 1', 'delete from registros_facturacion', 'delete from historial']) {
        await p.query(`select set_config('app.borrar_ejemplo', '${c.empresaId}', false)`)
        await expect(p.query(q)).rejects.toMatchObject({ code: expect.stringMatching(/^CU00/) })
      }
    })
  })

  it('un asiento descuadrado o vacío no se guarda, y un cobro de más tampoco', async () => {
    const id = await emitida()
    const [a] = await asientosDeDocumento(c, id)
    expect(await codigo(conEmpresa(c, (tx) => tx.insert(apuntes).values({ empresaId: c.empresaId, asientoId: a!.id, orden: 9, cuenta: '47700000', debe: 1n, haber: 0n })))).toBe('CU005')
    expect(await codigo(conEmpresa(c, (tx) => tx.execute(sql`insert into asientos (empresa_id, ejercicio, numero, fecha, tipo, concepto, documento_id) values (${c.empresaId}, ${Number(HOY.slice(0, 4))}, 99999, ${HOY}, 'cobro', 'x', ${id})`)))).toBe('CU005')
    expect(await codigo(conEmpresa(c, (tx) => tx.insert(cobros).values({ empresaId: c.empresaId, documentoId: id, fecha: HOY, importe: 12101n, medio: 'banco', asientoId: a!.id })))).toBe('CU004')
  })

  it('cambiar después el cliente o la empresa no cambia la factura', async () => {
    const otro = await crearContacto(c, contacto('Nombre antiguo'))
    const id = await emitida({ contactoId: otro })
    await conEmpresa(c, (tx) => tx.update(contactos).set({ razonSocial: 'Nombre nuevo' }).where(eq(contactos.id, otro)))
    await editarEmpresa(c, datos('Ventas Nueva SL'))
    expect(await obtenerFactura(c, id)).toMatchObject({ cliente: { razonSocial: 'Nombre antiguo' }, emisor: { razonSocial: 'Ventas SL' } })
    await editarEmpresa(c, datos('Ventas SL'))
  })
})

describe('emitir', () => {
  it('explica lo que falta y no gasta número', async () => {
    const antes = (await listarFacturas(c, { situacion: 'pendiente' })).cuantos
    const vacio = await borrador({ contactoId: null, lineas: [] })
    expect((await obtenerFactura(c, vacio))!.faltas).toEqual(['cliente', 'lineas'])
    await expect(emitirFactura(c, vacio)).rejects.toThrow('Elegir un cliente')
    const sinNif = await crearContacto(c, contacto('Sin NIF', { nif: '' }))
    await expect(borrador({ contactoId: sinNif }).then((id) => emitirFactura(c, id))).rejects.toThrow('NIF y el domicilio del cliente')
    await expect(borrador({ fecha: sumarDias(HOY, 1) }).then((id) => emitirFactura(c, id))).rejects.toThrow('futura')
    await expect(borrador({ fecha: sumarDias(HOY, -1) }).then((id) => emitirFactura(c, id))).rejects.toThrow('mismo orden')
    await expect(borrador({ lineas: [linea('-1', '100', 'iva21')] }).then((id) => emitirFactura(c, id))).rejects.toThrow('mayor que cero')
    expect((await listarFacturas(c, { situacion: 'pendiente' })).cuantos).toBe(antes)
    const [x, y] = [await emitida(), await emitida()].map((id) => obtenerFactura(c, id))
    expect((await y)!.numero! - (await x)!.numero!).toBe(1)
  })

  it('20 a la vez: números seguidos, sin huecos ni repetidos, y cadena correcta', async () => {
    await crearSerie(c, { nombre: 'Tienda', prefijo: 'T' })
    const T = (await listarSeries(c)).find((s) => s.prefijo === 'T')!.id
    const ids: string[] = []
    for (let i = 0; i < 20; i++) ids.push(await borrador({ serieId: i % 2 ? T : serieId }))
    const codigos = (await Promise.all(ids.map((id) => emitirFactura(c, id)))).map((r) => r.codigo).filter((x) => x.startsWith('T')).sort()
    expect(codigos).toEqual(Array.from({ length: 10 }, (_, i) => `T${HOY.slice(2, 4)}-${String(i + 1).padStart(4, '0')}`))
    const { rows } = await conEmpresa(c, (tx) => tx.execute(sql`select serie_id, max(numero) = count(*) as seguidos from documentos_venta where estado = 'emitida' group by 1`))
    expect(rows.every((r) => r.seguidos)).toBe(true)
    expect(await comprobarCadena(c)).toMatchObject({ bien: true, factura: null })
  })

  it('dos cobros a la vez no pasan del total', async () => {
    const id = await emitida()
    const r = await Promise.allSettled([1, 2, 3].map(() => registrarCobro(c, id, { fecha: HOY, importe: 6000n, medio: 'banco' })))
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(2)
  })

  it('la cadena delata un registro manipulado', async () => {
    await conDueno(entorno.bdDueno, async (p) => {
      const cambiar = async (importe: string) => {
        await p.query('alter table registros_facturacion disable trigger registros_facturacion_inalterable')
        await p.query(`update registros_facturacion set datos = jsonb_set(datos, '{ImporteTotal}', $1) where empresa_id = $2 and secuencia = 2`, [JSON.stringify(importe), c.empresaId])
        await p.query('alter table registros_facturacion enable trigger registros_facturacion_inalterable')
      }
      const [r] = await conEmpresa(c, (tx) => tx.select().from(registrosFacturacion).where(eq(registrosFacturacion.secuencia, 2)))
      await cambiar('1.00')
      expect(await comprobarCadena(c)).toEqual({ bien: false, registros: 1, factura: r!.datos.NumSerieFactura })
      await cambiar(String(r!.datos.ImporteTotal))
      expect((await comprobarCadena(c)).bien).toBe(true)
      expect((await estadoCadena(c)).eventos.map((e) => e.tipo).slice(0, 2)).toEqual(['cadena_correcta', 'cadena_rota'])
    })
  })
})

describe('separación y permisos', () => {
  it('otra empresa no ve ni usa nada de esta', async () => {
    const B: Contexto = { ...c, empresaId: await crearEmpresa({ usuarioId: eva, origen: 'web' }, datos('Otra SL')) }
    const id = await emitida()
    expect(await obtenerFactura(B, id)).toBeNull()
    expect(await obtenerContacto(B, cliente)).toBeNull()
    expect((await listarFacturas(B, {})).cuantos + (await listarContactos(B, {})).cuantos + (await listarAsientos(B, {})).cuantos).toBe(0)
    await expect(emitirFactura(B, id)).rejects.toThrow('ya no existe')
    const suSerie = (await listarSeries(B))[0]!.id
    // El cliente es de la otra empresa: la base de datos no deja enlazarlo
    expect(await codigo(borrador({ serieId: suSerie }, B))).toBe('23503')
    await conEmpresa(B, async (tx) => {
      for (const tabla of ['contactos', 'productos', 'cuentas', 'contadores', 'asientos', 'apuntes', 'documentos_venta', 'lineas_venta', 'vencimientos', 'cobros', 'registros_facturacion', 'eventos_facturacion', 'ventas_resumen'])
        expect((await tx.execute(sql.raw(`select 1 from ${tabla} where empresa_id = '${c.empresaId}'`))).rows, tabla).toEqual([])
    })
  })

  it('cada rol hace solo lo suyo', async () => {
    const [comercial, contable, empleado, asesor] = await Promise.all((['comercial', 'contable', 'empleado', 'asesor'] as const).map((r) => conRol(c.empresaId, r)))
    const id = await borrador({}, comercial)
    await emitirFactura(comercial!, id)
    await expect(listarAsientos(comercial!, {})).rejects.toThrow(SinPermiso)
    await expect(crearProducto(comercial!, { tipo: 'producto', nombre: 'x', referencia: null, descripcion: null, precio: '1', iva: 'iva21' })).rejects.toThrow(SinPermiso)
    await registrarCobro(contable!, id, { fecha: HOY, importe: 1n, medio: 'banco' })
    await expect(crearSerie(contable!, { nombre: 'x', prefijo: 'X' })).rejects.toThrow(SinPermiso)
    for (const f of [listarFacturas, listarContactos, listarProductos, listarCuentas]) await expect(f(empleado!, {})).rejects.toThrow(SinPermiso)
    expect((await listarFacturas(asesor!, {})).cuantos).toBeGreaterThan(0)
    expect((await listarAsientos(asesor!, {})).cuantos).toBeGreaterThan(0)
    await expect(borrador({}, asesor)).rejects.toThrow(SinPermiso)
    await expect(registrarCobro(asesor!, id, { fecha: HOY, importe: 1n, medio: 'banco' })).rejects.toThrow(SinPermiso)
    await expect(anadirCuenta(asesor!, { codigo: '62900001', nombre: 'x' })).rejects.toThrow(SinPermiso)
  })

  it('cuentas propias', async () => {
    await anadirCuenta(c, { codigo: '62900001', nombre: 'Limpieza' })
    await expect(anadirCuenta(c, { codigo: '62900001', nombre: 'Otra' })).rejects.toThrow('Ya existe')
    await expect(anadirCuenta(c, { codigo: '99900001', nombre: 'Otra' })).rejects.toThrow('cuadro oficial')
    await expect(anadirCuenta(c, { codigo: '629001', nombre: 'Otra' })).rejects.toThrow('8 cifras')
  })
})

describe('PDF y empresa de ejemplo', () => {
  it('el PDF se guarda al pedirlo y sale igual si hay que rehacerlo', async () => {
    const id = await emitida({ notas: 'Gracias', descuento: '10', lineas: [linea('1', '100', 'iva21'), linea('2', '50', 'exenta20')] })
    const f = (await obtenerFactura(c, id))!
    const a = await pdfFactura(f)
    expect(a.subarray(0, 5).toString()).toBe('%PDF-')
    await registrarCobro(c, id, { fecha: HOY, importe: 100n, medio: 'banco' })
    await borrarPdfs(c.empresaId)
    expect((await pdfFactura((await obtenerFactura(c, id))!)).equals(a)).toBe(true)
  })

  it('la empresa de ejemplo cuadra, se borra entera y nadie puede borrar una de verdad', async () => {
    const id = await crearEjemplo({ usuarioId: eva, origen: 'web' })
    const e: Contexto = { ...c, empresaId: id }
    const cuentas = await listarCuentas(e, {})
    const r = await resumenInicio(e)
    expect(cuentas.reduce((x, k) => x + k.debe - k.haber, 0n)).toBe(0n)
    expect(cuentas.filter((k) => k.codigo.startsWith('430')).reduce((x, k) => x + k.debe - k.haber, 0n)).toBe(r.pendiente)
    expect(r.vencidas).toBeGreaterThan(0)
    expect(r.proximos.length).toBeGreaterThan(0)
    expect((await comprobarCadena(e)).bien).toBe(true)
    const contable = await conRol(id, 'contable')
    await expect(borrarEjemplo(contable)).rejects.toThrow(SinPermiso)
    await expect(borrarEjemplo(c)).rejects.toThrow(SinPermiso)
    expect(await codigo(conEmpresa(c, (tx) => tx.execute(sql`select borrar_ejemplo(${c.empresaId})`)))).toBe('CU007')
    await borrarEjemplo(e)
    await conDueno(entorno.bdDueno, async (p) => {
      const { rows } = await p.query(`select table_name as t from information_schema.columns where table_schema = 'public' and column_name = 'empresa_id'`)
      expect(rows.length).toBeGreaterThan(14)
      for (const { t } of rows) expect((await p.query(`select 1 from ${t} where empresa_id = $1`, [id])).rowCount, t).toBe(0)
      expect((await p.query('select 1 from empresas where id = $1', [id])).rowCount).toBe(0)
    })
    expect((await listarFacturas(c, {})).cuantos).toBeGreaterThan(0)
  })
})

describe('mucho volumen', () => {
  it('150 operaciones al azar: todo cuadra y los clientes suman lo mismo que la 430', async () => {
    let s = 7
    const azar = (n: number) => { s = (s * 48271) % 2147483647; return s % n }
    const otros = [cliente, await crearContacto(c, contacto('Azar Uno')), await crearContacto(c, contacto('Azar Dos'))]
    for (let i = 0; i < 60; i++) {
      const id = await borrador({
        contactoId: otros[azar(3)], descuento: String(azar(30)), preciosConIva: azar(2) === 0, retencion: azar(3) ? null : 'irpf7',
        lineas: Array.from({ length: 1 + azar(4) }, () => linea(String((1 + azar(9999)) / 1000), String((1 + azar(999999)) / 1000), ['iva21', 'iva10', 'iva4', 'exenta20'][azar(4)]!, { tipo: azar(2) ? 'producto' : 'servicio' })),
        plazos: azar(2) ? [{ dias: 0, pct: '100' }] : [{ dias: 15, pct: '33.33' }, { dias: 45, pct: '66.67' }],
      })
      if ((await obtenerFactura(c, id))!.total <= 0n) continue
      await emitirFactura(c, id)
      for (let k = azar(3); k > 0; k--) {
        const f = (await obtenerFactura(c, id))!
        if (f.pendiente > 0n) await registrarCobro(c, id, { fecha: HOY, importe: k === 1 ? f.pendiente : f.pendiente / 2n + 1n, medio: azar(2) ? 'banco' : 'caja' })
      }
      if (azar(4) === 0) { const k = (await obtenerFactura(c, id))!.cobros[0]; if (k) await anularCobro(c, k.id) }
    }
    const cuentas = await listarCuentas(c, {})
    const suma = (xs: bigint[]) => xs.reduce((a, b) => a + b, 0n)
    expect(suma(cuentas.map((x) => x.debe))).toBe(suma(cuentas.map((x) => x.haber)))
    const { pendiente } = await listarFacturas(c, {})
    expect(suma(cuentas.filter((x) => x.codigo.startsWith('430')).map((x) => x.debe - x.haber))).toBe(pendiente)
    expect(suma((await listarContactos(c, {})).filas.map((x) => x.pendiente))).toBe(pendiente)
    const { rows } = await conEmpresa(c, (tx) => tx.execute(sql`select 1 from apuntes group by asiento_id having sum(debe) <> sum(haber)`))
    expect(rows).toEqual([])
    expect((await comprobarCadena(c)).bien).toBe(true)
  })

  it('con 20.000 facturas los listados tardan menos de 1 segundo', async () => {
    const G: Contexto = { ...c, empresaId: await crearEmpresa({ usuarioId: eva, origen: 'web' }, datos('Grande SL')) }
    const k = await crearContacto(G, contacto('Peña Íñigo'))
    const s = (await listarSeries(G))[0]!.id
    await conDueno(entorno.bdDueno, async (p) => {
      // Se rellena por detrás y sin historial: aquí solo se mide la lectura
      await p.query('begin')
      for (const t of ['documentos_venta', 'asientos', 'apuntes', 'vencimientos', 'cobros', 'cuentas']) await p.query(`alter table ${t} disable trigger user`)
      await p.query(`insert into cuentas (empresa_id, codigo, nombre) values ($1, '43000001', 'Peña'), ($1, '70500000', 'Servicios'), ($1, '57200000', 'Banco')`, [G.empresaId])
      await p.query(`create temp table n on commit drop as select i, gen_random_uuid() as d, gen_random_uuid() as a, date '2026-01-01' + (i % 360) as f from generate_series(1, 20000) i`)
      await p.query(`insert into documentos_venta (id, empresa_id, estado, serie_id, anio, numero, codigo, fecha, contacto_id, base, total, desglose, emisor, cliente, emitida_en, asiento_id)
        select d, $1::uuid, 'emitida', $2::uuid, 2026, i, 'F26-' || lpad(i::text, 5, '0'), f, $3::uuid, 1000 + i, 1000 + i, '[]', '{}', jsonb_build_object('razonSocial', 'Cliente ' || i), now(), a from n`, [G.empresaId, s, k])
      await p.query(`insert into asientos (id, empresa_id, ejercicio, numero, fecha, tipo, concepto, documento_id) select a, $1::uuid, 2026, i, f, 'factura_emitida', 'Factura ' || i, d from n`, [G.empresaId])
      await p.query(`insert into apuntes (empresa_id, asiento_id, orden, cuenta, debe, haber) select $1::uuid, a, 0, '43000001', 1000 + i, 0 from n union all select $1::uuid, a, 1, '70500000', 0, 1000 + i from n`, [G.empresaId])
      await p.query(`insert into vencimientos (empresa_id, documento_id, orden, fecha, importe) select $1::uuid, d, 0, f + 30, 1000 + i from n`, [G.empresaId])
      await p.query(`insert into cobros (empresa_id, documento_id, fecha, importe, medio, asiento_id) select $1::uuid, d, f, 500, 'banco', a from n where i % 2 = 0`, [G.empresaId])
      await p.query('set constraints all immediate')
      for (const t of ['documentos_venta', 'asientos', 'apuntes', 'vencimientos', 'cobros', 'cuentas']) await p.query(`alter table ${t} enable trigger user`)
      await p.query('commit'); await p.query('analyze')
    })
    const tardan: Record<string, number> = {}
    const mide = async (nombre: string, fn: () => Promise<unknown>) => { const t0 = performance.now(); await fn(); tardan[nombre] = Math.round(performance.now() - t0) }
    await mide('facturas', () => listarFacturas(G, {}))
    await mide('buscar', () => listarFacturas(G, { q: 'cliente 1999' }))
    await mide('vencidas por importe', () => listarFacturas(G, { situacion: 'vencida', orden: 'total', pagina: 100 }))
    await mide('contactos', () => listarContactos(G, { orden: 'pendiente' }))
    await mide('diario', () => listarAsientos(G, { pagina: 400 }))
    await mide('mayor', () => mayor(G, '43000001', { desde: '2026-06-01', pagina: 100 }))
    await mide('inicio', () => resumenInicio(G))
    console.log('Milisegundos con 20.000 facturas:', JSON.stringify(tardan))
    expect(Math.max(...Object.values(tardan)), JSON.stringify(tardan)).toBeLessThan(1000)
    expect((await listarFacturas(G, { q: 'F26-00042' })).filas).toHaveLength(1)
  })
})
