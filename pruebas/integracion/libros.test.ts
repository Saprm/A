import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bd, cerrarBd, conEmpresa, type Contexto } from '@/db/conexion'
import { empresas, usuarios } from '@/db/esquema'
import { amortizarAnio, aniosConAsientos } from '@/modulos/contabilidad/cierre'
import { esquemaAsiento } from '@/modulos/contabilidad/esquema'
import { balance, sumasSaldos } from '@/modulos/contabilidad/informes'
import { pasarACompleta, pasarASimplificada, saldosParaCompleta } from '@/modulos/contabilidad/modo'
import { aEuros, paraEditar } from '@/modulos/dinero/calculo'
import { hoy } from '@/modulos/dinero/fechas'
import { borrarEjemplo, crearEjemplo, crearEjemploAutonomo } from '@/modulos/ejemplo/servicio'
import { crearEmpresa, editarEmpresa } from '@/modulos/empresas/servicio'
import { porTrimestre, sumarFilas } from '@/modulos/libros/calculo'
import { esquemaIngreso, esquemaProvision } from '@/modulos/libros/esquema'
import { aniosConLibros, anotacionDe, anotarIngreso, guardarProvision, libroBienes, libroGastos, libroIngresos, libroProvisiones, quitarIngreso, quitarProvision } from '@/modulos/libros/servicio'
import { crearPropietario } from '@/modulos/usuarios/servicio'

const total = async (x: Contexto, dia: string) => { const b = await balance(x, dia); return [b.activo.find((l) => l.id === 'activo')!.ahora, b.pasivo.find((l) => l.id === 'pasivo')!.ahora] as const }
const este = Number(hoy().slice(0, 4)), pasado = este - 1
let eva: string, c: Contexto
beforeAll(async () => {
  const [p] = await bd().select().from(usuarios).where(eq(usuarios.esPropietario, true))
  eva = p?.id ?? await crearPropietario({ nombre: 'Eva', email: 'eva@prueba.es', clave: 'una clave larga' })
  c = { usuarioId: eva, origen: 'web', empresaId: await crearEjemploAutonomo({ usuarioId: eva, origen: 'web' }) }
}, 60_000)
afterAll(cerrarBd)

/** Ingresos menos gastos según los asientos, sin lo que se gana o pierde al vender bienes. */
const porAsientos = (anio: number) => conEmpresa(c, async (tx) => BigInt((await tx.execute<{ v: string }>(sql`select coalesce(sum(a.haber - a.debe), 0)::text as v from apuntes a join asientos s on s.id = a.asiento_id where s.empresa_id = ${c.empresaId} and s.ejercicio = ${anio} and a.cuenta ~ '^[67]' and a.cuenta !~ '^(67|77|630)' and s.tipo not in ('regularizacion','cambio_modo')`)).rows[0]!.v))

describe('libros de un autónomo', () => {
  it('ingresos y gastos dan lo mismo que los asientos', async () => {
    const i = await libroIngresos(c, pasado), g = await libroGastos(c, pasado)
    expect(i).toHaveLength(12)
    expect(i[0]).toMatchObject({ concepto: 'explotacion', base: 90000n, pct: '21', cuota: 18900n, retencionPct: '15', retencion: 13500n, importe: 90000n })
    expect(sumarFilas(i).importe - sumarFilas(g).importe).toBe(await porAsientos(pasado))
    expect(porTrimestre(i).reduce((n, x) => n + x.importe, 0n)).toBe(sumarFilas(i).importe)
    expect(g.filter((x) => x.concepto === 'cuotaAutonomo')).toHaveLength(12)
    expect(g.find((x) => x.concepto === 'bienInversion')).toMatchObject({ base: 140000n, cuota: 29400n, importe: 0n })
    expect(g.find((x) => x.concepto === 'profesionales')).toMatchObject({ base: 6000n, retencionPct: '15', retencion: 900n })
    expect(await aniosConLibros(c)).toContain(pasado)
  })

  it('una factura se enseña como su anotación, y el suplido va a su libro', async () => {
    const con = (await libroProvisiones(c, pasado)), s = con.find((x) => x.clase === 'suplido')!
    expect(con.map((x) => [x.clase, x.importe])).toEqual([['provision', 12788n], ['suplido', 12788n]])
    const suyas = await anotacionDe(c, 'venta', s.href!.split('/').pop()!)
    expect(suyas).toHaveLength(1); expect(suyas[0]!.importe).toBe(suyas[0]!.base)
    const p = con[0]!.id
    await guardarProvision(c, p, esquemaProvision.parse({ contactoId: (await conEmpresa(c, (tx) => tx.execute<{ id: string }>(sql`select contacto_id as id from provisiones where id = ${p}`))).rows[0]!.id, fecha: `${pasado}-05-03`, importe: '200', concepto: 'Adelanto', factura: '' }))
    expect((await libroProvisiones(c, pasado))[0]).toMatchObject({ importe: 20000n, concepto: 'Adelanto' })
    await quitarProvision(c, p); expect(await libroProvisiones(c, pasado)).toHaveLength(1)
  })

  it('el ordenador se amortiza y sale en los bienes y en los gastos', async () => {
    await amortizarAnio(c, pasado)
    const [b] = await libroBienes(c, pasado)
    expect(b).toMatchObject({ valor: 140000n, factura: 'V-2044', porcentaje: '25' })
    expect(b!.cuota).toBeGreaterThan(0n); expect(b!.acumulada).toBe(b!.cuota)
    const g = await libroGastos(c, pasado)
    expect(sumarFilas(g.filter((x) => x.concepto === 'amortizacionMaterial')).importe).toBe(b!.cuota)
    expect(sumarFilas(await libroIngresos(c, pasado)).importe - sumarFilas(g).importe).toBe(await porAsientos(pasado))
  })

  it('un ingreso sin factura se anota y se quita', async () => {
    const antes = sumarFilas(await libroIngresos(c, pasado)).importe
    await anotarIngreso(c, esquemaIngreso.parse({ fecha: `${pasado}-06-01`, importe: '500', concepto: 'Ayuda del ayuntamiento', tipo: 'subvencion' }))
    const x = (await libroIngresos(c, pasado)).find((y) => y.quitar)!
    expect(x).toMatchObject({ concepto: 'subvenciones', importe: 50000n })
    await quitarIngreso(c, x.id.slice(0, 36))
    expect(sumarFilas(await libroIngresos(c, pasado)).importe).toBe(antes)
  })

  it('pasa a la completa con sus saldos, cuadra, y vuelve', async () => {
    const libro = sumarFilas(await libroGastos(c, pasado)).importe, propuesta = await saldosParaCompleta(c)
    expect(propuesta.reduce((n, x) => n + x.saldo, 0n)).toBe(0n)
    expect(propuesta.some((x) => /^[67]/.test(x.codigo))).toBe(false)
    const d = (fecha: string) => esquemaAsiento.parse({ fecha, concepto: 'Apertura', apuntes: propuesta.map((x) => ({ cuenta: x.codigo, debe: x.saldo > 0n ? paraEditar(aEuros(x.saldo), 2) : '', haber: x.saldo < 0n ? paraEditar(aEuros(-x.saldo), 2) : '' })) })
    await expect(pasarACompleta(c, d(`${pasado}-07-01`), {})).rejects.toThrow()
    await pasarACompleta(c, d(`${este}-01-01`), {})
    const s = await sumasSaldos(c, `${este}-01-01`, `${este}-12-31`)
    for (const x of propuesta) expect(s.find((y) => y.codigo === x.codigo), x.codigo).toBeDefined()
    const b = await total(c, hoy()); expect(b[0]).toBe(b[1]); expect(b[0]).toBeGreaterThan(0n)
    expect(sumarFilas(await libroGastos(c, pasado)).importe).toBe(libro)
    expect((await aniosConAsientos(c)).map((x) => x.anio)).not.toContain(pasado)
    await expect(pasarACompleta(c, d(`${este}-01-01`), {})).rejects.toThrow()
    await pasarASimplificada(c)
    const [e] = await bd().execute<{ n: number }>(sql`select 1 as n`).then(() => conEmpresa(c, (tx) => tx.select().from(empresas).where(eq(empresas.id, c.empresaId))))
    expect(e).toMatchObject({ modo: 'simplificada', completaDesde: null })
    // Otra vez, con la foto que ya había
    await pasarACompleta(c, d(`${este}-01-01`), {})
    expect(await total(c, hoy())).toEqual(b)
    await pasarASimplificada(c)
  })

  it('una sociedad no puede llevar la simplificada', async () => {
    const datos = { tipo: 'sl' as const, razonSocial: 'Libros SL', nombreComercial: null, nif: 'B12345674', direccion: 'Calle Mayor 1', codigoPostal: '28013', municipio: 'Madrid', provincia: 'Madrid', email: null, telefono: null }
    const s: Contexto = { ...c, empresaId: await crearEmpresa({ usuarioId: eva, origen: 'web' }, datos) }
    await expect(pasarASimplificada(s)).rejects.toThrow()
    await expect(editarEmpresa(c, datos)).rejects.toThrow()
  })

  it('los ejemplos se borran enteros, y el de la sociedad trae un año para cerrar', async () => {
    const e: Contexto = { ...c, empresaId: await crearEjemplo({ usuarioId: eva, origen: 'web' }) }
    expect((await aniosConAsientos(e)).map((x) => x.anio)).toContain(pasado)
    const b = await total(e, `${pasado}-12-31`); expect(b[0]).toBe(b[1])
    for (const x of [c, e]) { await borrarEjemplo(x); expect(await conEmpresa(x, (tx) => tx.select().from(empresas).where(eq(empresas.id, x.empresaId))).catch(() => [])).toEqual([]) }
  }, 60_000)
})
