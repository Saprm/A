import fs from 'node:fs/promises'
import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bd, cerrarBd, codigoError, conEmpresa, type Contexto } from '@/db/conexion'
import { usuarios } from '@/db/esquema'
import { amortizarAnio, aniosConAsientos, apuntarTitular, cerrarAnio, datosCierre, deshacerCierre, deshacerIva, deshacerPaso, guardarExistencias, guardarImpuesto, liquidarIva } from '@/modulos/contabilidad/cierre'
import { datosCuentas, guardarMemoria, guardarReparto } from '@/modulos/contabilidad/cuentas-anuales'
import { esquemaAsiento } from '@/modulos/contabilidad/esquema'
import { balance, resultado, sumasSaldos } from '@/modulos/contabilidad/informes'
import { deshacerManual, guardarManual } from '@/modulos/contabilidad/manuales'
import { dibujarCuentas } from '@/modulos/contabilidad/pdf'
import { bloquearAnio } from '@/modulos/contabilidad/meses'
import { crearEmpresa } from '@/modulos/empresas/servicio'
import { crearPropietario } from '@/modulos/usuarios/servicio'

const datos = (razonSocial: string, tipo: 'sl' | 'autonomo' = 'sl') => ({ tipo, razonSocial, nombreComercial: null, nif: 'B12345674', direccion: 'Calle Mayor 1', codigoPostal: '28013', municipio: 'Madrid', provincia: 'Madrid', email: null, telefono: null })
const codigo = (p: Promise<unknown>) => p.then(() => 'sin error', codigoError)
let eva: string
const nueva = async (nombre: string, tipo: 'sl' | 'autonomo' = 'sl'): Promise<Contexto> => ({ usuarioId: eva, empresaId: await crearEmpresa({ usuarioId: eva, origen: 'web' }, datos(nombre, tipo)), origen: 'web' })
const apuntar = (c: Contexto, fecha: string, ...apuntes: [string, number][]) => guardarManual(c, null, esquemaAsiento.parse({ fecha, concepto: 'Prueba', apuntes: apuntes.map(([cuenta, v]) => ({ cuenta: cuenta.padEnd(8, '0'), debe: v > 0 ? String(v) : '', haber: v < 0 ? String(-v) : '' })) }))
/** Lo que queda en cada cuenta a un día, contándolo todo, también el cierre y la apertura. */
const saldos = (c: Contexto, hasta: string) => conEmpresa(c, async (tx) => Object.fromEntries((await tx.execute<{ cuenta: string; saldo: string }>(sql`select a.cuenta, sum(a.debe - a.haber)::text as saldo from apuntes a join asientos s on s.id = a.asiento_id where a.empresa_id = ${c.empresaId} and s.fecha <= ${hasta} group by 1 having sum(a.debe - a.haber) <> 0 order by 1`)).rows.map((x) => [x.cuenta.replace(/0+$/, ''), Number(x.saldo) / 100])))
const impuesto = { ajustes: 0n, bases: 0n, deducciones: 0n, regimen: 'micro' as const, pct: null }

beforeAll(async () => {
  const [p] = await bd().select().from(usuarios).where(eq(usuarios.esPropietario, true))
  eva = p?.id ?? await crearPropietario({ nombre: 'Eva', email: 'eva@prueba.es', clave: 'una clave larga' })
})
afterAll(cerrarBd)

describe('cierre de una sociedad', () => {
  let c: Contexto
  beforeAll(async () => {
    c = await nueva('Cierre SL')
    await apuntar(c, '2026-01-02', ['572', 3000], ['100', -3000])
    await apuntar(c, '2026-02-10', ['430', 1210], ['700', -1000], ['477', -210])
    await apuntar(c, '2026-03-10', ['600', 2000], ['472', 420], ['400', -2420])
    await apuntar(c, '2026-05-10', ['430', 12100], ['700', -10000], ['477', -2100])
    await apuntar(c, '2026-10-05', ['473', 100], ['572', -100])
    await apuntar(c, '2026-11-05', ['629', 1000], ['572', -1000])
  })

  it('los trimestres van en orden y lo que queda a favor se resta después', async () => {
    await expect(liquidarIva(c, 2026, 2, true)).rejects.toThrow()
    await liquidarIva(c, 2026, 1, true)
    expect(await saldos(c, '2026-03-31')).toMatchObject({ '47': 210 })
    await liquidarIva(c, 2026, 2, true)
    const s = await saldos(c, '2026-06-30')
    expect(s).toMatchObject({ '475': -1890 }); expect(s['47']).toBeUndefined(); expect(s['477']).toBeUndefined()
    await expect(deshacerIva(c, 2026, 1)).rejects.toThrow()
    await expect(liquidarIva(c, 2026, 3, true)).rejects.toThrow()
    const d = await datosCierre(c, 2026)
    expect(d.iva.map((x) => [x.acabado, !!x.propuesta])).toEqual([[true, false], [true, false], [true, false], [true, false]])
    await deshacerIva(c, 2026, 2); expect((await saldos(c, '2026-06-30'))['477']).toBe(-2100)
    await liquidarIva(c, 2026, 2, false)
    expect(await saldos(c, '2026-06-30')).toMatchObject({ '47': 210, '475': -2100 })
  })

  it('existencias e impuesto: 8.500 de beneficio al 19 % son 1.615, menos 100 ya adelantados', async () => {
    await expect(guardarExistencias(c, 2026, [{ cuenta: '30000000', valor: 0n }])).rejects.toThrow()
    await guardarExistencias(c, 2026, [{ cuenta: '30000000', valor: 50000n }])
    expect(await saldos(c, '2026-12-31')).toMatchObject({ '3': 500, '61': -500 })
    await guardarImpuesto(c, 2026, impuesto)
    await expect(guardarImpuesto(c, 2026, impuesto)).rejects.toThrow()
    expect(await saldos(c, '2026-12-31')).toMatchObject({ '63': 1615, '4752': -1515 })
    expect((await datosCierre(c, 2026)).impuesto.guardado).toMatchObject({ cuota: '161500' })
    await deshacerPaso(c, 2026, 'impuesto'); await deshacerPaso(c, 2026, 'existencias')
    expect((await datosCierre(c, 2026)).impuesto.guardado).toBeNull()
    await guardarExistencias(c, 2026, [{ cuenta: '30000000', valor: 50000n }]); await guardarImpuesto(c, 2026, impuesto)
  })

  it('cierra, abre el siguiente, el balance cuadra y el resultado es el de pérdidas y ganancias', async () => {
    const antes = await saldos(c, '2026-12-31'), previsto = await datosCierre(c, 2026)
    expect(previsto.propuestas.map((x) => x.tipo)).toEqual(['regularizacion', 'cierre', 'reapertura'])
    expect(previsto.resultado).toBe(688500n)
    await cerrarAnio(c, 2026)
    await expect(cerrarAnio(c, 2026)).rejects.toThrow()
    expect(await saldos(c, '2026-12-31')).toEqual({})
    const abierto = await saldos(c, '2027-01-01'), patrimonio = Object.fromEntries(Object.entries(antes).filter(([k]) => !/^[67]/.test(k)))
    expect(abierto).toEqual({ ...patrimonio, '129': -6885 })
    const d = await datosCierre(c, 2026)
    expect(d).toMatchObject({ cerrado: true, resultado: 688500n, propuestas: [] })
    const linea = (l: { id: string; ahora: bigint }[], id: string) => l.find((x) => x.id === id)?.ahora
    for (const dia of ['2026-12-31', '2027-01-02']) { const b = await balance(c, dia); expect(linea(b.activo, 'activo')).toBe(1592000n); expect(linea(b.pasivo, 'pasivo')).toBe(1592000n); expect(linea(b.pasivo, dia < '2027' ? 'pn18' : 'pn16')).toBe(688500n) }
    expect(linea((await resultado(c, '2026-12-31')).lineas, 'resultado')).toBe(688500n)
    // El de sumas y saldos enseña los gastos y los ingresos antes de pasarlos a resultados
    expect((await sumasSaldos(c, '2026-01-01', '2026-12-31')).find((x) => x.codigo === '70000000')).toMatchObject({ haber: 1100000n, saldo: -1100000n })
    expect((await aniosConAsientos(c)).find((x) => x.anio === 2026)!.cerrado).toBe(true)
  })

  it('con el año cerrado no se toca nada suyo, ni siquiera saltándose el programa', async () => {
    await expect(apuntar(c, '2026-07-01', ['629', 10], ['572', -10])).rejects.toThrow()
    expect(await codigo(conEmpresa(c, (tx) => tx.execute(sql`insert into asientos (empresa_id, numero, ejercicio, fecha, tipo, concepto) values (${c.empresaId}, 9999, 2026, '2026-07-01', 'manual', 'x')`)))).toBe('CU010')
    expect(await codigo(conEmpresa(c, (tx) => tx.execute(sql`update apuntes set debe = debe + 1 where empresa_id = ${c.empresaId} and debe > 0`)))).not.toBe('sin error')
    await expect(deshacerPaso(c, 2026, 'existencias')).rejects.toThrow()
    await apuntar(c, '2027-01-02', ['629', 10], ['572', -10])
  })

  it('cuentas anuales: las cifras salen solas, lo demás se rellena y el PDF se dibuja', async () => {
    const d = await datosCuentas(c, 2026), de = (id: string) => d.apartados.find((a) => a.id === id)!
    expect(d).toMatchObject({ cerrado: true, campos: 40, faltan: 40, minimo: 60000n, reparto: { legal: 60000n, perdidas: 0n, dividendos: 0n, voluntarias: 628500n } })
    // 2.420 € de saldo final entre dos, por 365, entre 3.000 € de compras y servicios
    expect(de('m10').pago).toEqual({ ahora: 147, antes: null })
    expect(de('m7').tabla!.filas.at(-1)).toMatchObject({ importes: [0n, 988500n, 988500n] })
    expect(de('m8').tabla!.filas.at(-1)).toMatchObject({ importes: [161500n] })
    // «No hay» solo se propone cuando las cuentas lo dicen
    expect(de('m3').campos.find((x) => x.clave === 'n_existencias')!.ejemplo).toContain('valor neto realizable')
    expect(de('m3').campos.find((x) => x.clave === 'n_intangible')!.ejemplo).toContain('no tiene')
    expect(de('m1').campos[0]!.ejemplo).toBeNull()
    await guardarMemoria(c, 2026, { objeto: '  Panadería\r\ny café ' }); await guardarMemoria(c, 2026, { o_empleados: '1,5', firma_fecha: '2027-01-02' })
    await expect(guardarMemoria(c, 2026, { firma_fecha: '2026-12-31' })).rejects.toThrow()
    expect((await datosCuentas(c, 2026)).faltan).toBe(37)
    await expect(guardarReparto(c, 2026, { legal: 59999n, perdidas: 0n, dividendos: 0n })).rejects.toThrow('600,00')
    await expect(guardarReparto(c, 2026, { legal: 60000n, perdidas: 0n, dividendos: 628501n })).rejects.toThrow()
    await guardarReparto(c, 2026, { legal: 60000n, perdidas: 0n, dividendos: 100000n })
    const e = await datosCuentas(c, 2026)
    expect(e.reparto).toEqual({ legal: 60000n, perdidas: 0n, dividendos: 100000n, voluntarias: 528500n }); expect(e.apartados[0]!.campos[0]!.valor).toBe('Panadería\ny café')
    const pdf = await dibujarCuentas(e); expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    if (process.env.VER_PDF) await fs.writeFile(process.env.VER_PDF, pdf)
  })

  it('se deshace y se vuelve a cerrar, hasta que se bloquea', async () => {
    await deshacerCierre(c, 2026)
    expect((await saldos(c, '2026-12-31'))['7']).toBe(-11000)
    expect((await datosCierre(c, 2026)).cerrado).toBe(false)
    await apuntar(c, '2026-12-30', ['629', 5], ['572', -5])
    // El resultado ha cambiado desde que se calculó el impuesto
    const d = await datosCierre(c, 2026); expect(BigInt(d.impuesto.guardado!.antes)).not.toBe(d.impuesto.antes)
    await cerrarAnio(c, 2026); await bloquearAnio(c, 2026)
    await expect(deshacerCierre(c, 2026)).rejects.toThrow()
    expect((await datosCierre(c, 2026)).meses.bloqueados).toBe(12)
    await expect(datosCierre(c, 2027)).resolves.toMatchObject({ terminado: false, anterior: null })
    await expect(cerrarAnio(c, 2027)).rejects.toThrow()
  })
})

describe('cierre de un autónomo con contabilidad completa', () => {
  it('su cuenta pasa al capital, y antes va el año anterior', async () => {
    const c = await nueva('Ana', 'autonomo')
    const viejo = await apuntar(c, '2025-06-01', ['550', 100], ['705', -100])
    await apuntar(c, '2026-06-01', ['572', 1000], ['705', -1000]); await apuntar(c, '2026-07-01', ['550', 300], ['572', -300])
    await expect(cerrarAnio(c, 2026)).rejects.toThrow('2025')
    await expect(guardarImpuesto(c, 2026, impuesto)).rejects.toThrow()
    await deshacerManual(c, viejo)
    await apuntarTitular(c, 2026)
    expect(await saldos(c, '2026-12-31')).toMatchObject({ '102': 300, '572': 700 })
    await expect(amortizarAnio(c, 2026)).rejects.toThrow()
    await cerrarAnio(c, 2026)
    expect(await saldos(c, '2027-01-01')).toEqual({ '102': 300, '129': -1000, '572': 700 })
  })
})
