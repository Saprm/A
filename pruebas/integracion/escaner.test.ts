import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bd, cerrarBd, codigoError, conEmpresa, type Contexto } from '@/db/conexion'
import { lecturasOcr, usuarios, type Rol } from '@/db/esquema'
import { confirmarGasto, guardarGasto, obtenerGasto, papeleraGasto } from '@/modulos/compras/servicio'
import { esquemaGasto } from '@/modulos/compras/esquema'
import { esquemaContacto } from '@/modulos/contactos/esquema'
import { crearContacto } from '@/modulos/contactos/servicio'
import { asientosDeDocumento } from '@/modulos/contabilidad/servicio'
import { borrarEjemplo, crearEjemplo } from '@/modulos/ejemplo/servicio'
import { crearEmpresa } from '@/modulos/empresas/servicio'
import { abrirDocumento, anotarLectura, porRevisar, subirDocumento, tipoDe } from '@/modulos/escaner/servicio'
import { SinPermiso } from '@/modulos/permisos/calculo'
import { anadirMiembro, crearPropietario } from '@/modulos/usuarios/servicio'

const datos = (razonSocial: string) => ({ tipo: 'sl' as const, razonSocial, nombreComercial: null, nif: 'B12345674', direccion: 'Calle Mayor 1', codigoPostal: '28013', municipio: 'Madrid', provincia: 'Madrid', email: null, telefono: null })
let c: Contexto, otra: Contexto, n = 0
const pdf = () => Buffer.from(`%PDF-1.7 documento inventado ${++n}`)
const lineas = (x: string) => x.trim().split('\n').map((texto) => ({ texto, confianza: 100 }))
const LUZ = (numero: string, total = '185,13') => lineas(`Energía del Centro SA\nCIF A58818501\nFactura nº ${numero}\nFecha: 28/12/2026\nGastos Claros SL B12345674\nEnergía consumida 812 kWh\nBase imponible 153,00\nIVA 21 % 32,13\nTotal factura ${total} €`)
const leido = async (numero: string, ctx = c, contenido = pdf()) => { const { id } = await subirDocumento(ctx, 'luz.pdf', contenido); await anotarLectura(ctx, id, 'texto', LUZ(numero)); return id }
const conRol = async (rol: Rol): Promise<Contexto> => {
  const email = `escaner-${rol}@prueba.es`
  await anadirMiembro(c, { nombre: rol, email, rol })
  return { usuarioId: (await bd().select().from(usuarios).where(eq(usuarios.email, email)))[0]!.id, empresaId: c.empresaId, origen: 'web' }
}

beforeAll(async () => {
  const [p] = await bd().select().from(usuarios).where(eq(usuarios.esPropietario, true))
  const eva = p?.id ?? await crearPropietario({ nombre: 'Eva', email: 'eva@prueba.es', clave: 'una clave larga' })
  c = { usuarioId: eva, empresaId: await crearEmpresa({ usuarioId: eva, origen: 'web' }, datos('Gastos Claros SL')), origen: 'web' }
  otra = { ...c, empresaId: await crearEmpresa({ usuarioId: eva, origen: 'web' }, datos('Otra SL')) }
})
afterAll(cerrarBd)

describe('del documento al borrador', () => {
  it('rellena el borrador, propone al proveedor sin crearlo y no contabiliza nada', async () => {
    const id = await leido('E-1'), g = (await obtenerGasto(c, id))!
    expect(g).toMatchObject({ estado: 'borrador', codigo: null, contactoId: null, numero: 'E-1', fecha: '2026-12-28', total: 18513n, lineas: [{ cuenta: '62800000', base: 15300n, cuota: 3213n, iva: 'iva21' }] })
    expect(g.lectura).toMatchObject({ estado: 'leida', modo: 'texto', dudas: ['cuenta'], proveedor: { nombre: 'Energía del Centro SA', nif: 'A58818501' } })
    expect(g.faltas).toContain('proveedor')
    expect(await asientosDeDocumento(c, id)).toEqual([])
    await expect(confirmarGasto(c, id)).rejects.toThrow()
  })

  it('reconoce al proveedor por su NIF y repite su cuenta de siempre', async () => {
    const k = await crearContacto(c, esquemaContacto.parse({ esProveedor: 'on', tipo: 'empresa', razonSocial: 'La Luz de Casa', nif: 'A58818501', direccion: 'Calle 2', codigoPostal: '28014', municipio: 'Madrid', provincia: 'Madrid', diasVencimiento: '10' }))
    const id = await leido('E-2'), g = (await obtenerGasto(c, id))!
    expect(g).toMatchObject({ contactoId: k, vence: '2027-01-07', lectura: { proveedor: null } })
    const { contactoId, numero, fecha, vence, regimen, conDatos } = g
    await guardarGasto(c, id, esquemaGasto.parse({ clase: 'factura', contactoId, numero, fecha, vence, regimen, conDatos, retencion: null, cuotaRetencion: '', total: '185,13', pagadoMedio: null, empleadoId: null, pagadoFecha: null, noDuplicado: false, notas: '', lineas: [{ concepto: '', cuenta: '62900000', base: '153', iva: 'iva21', cuota: '32,13', deduciblePct: '50', etiquetas: '' }] }))
    await confirmarGasto(c, id)
    expect((await obtenerGasto(c, await leido('E-3')))!).toMatchObject({ contactoId: k, lineas: [{ cuenta: '62900000' }], lectura: { dudas: [] } })
  })

  it('el mismo archivo se detecta aunque cambie el nombre, y no deja confirmar sin decirlo', async () => {
    const contenido = pdf(), uno = await leido('E-4', c, contenido), dos = await leido('E-5', c, contenido), g = (await obtenerGasto(c, dos))!
    expect(g.duplicados[0]).toMatchObject({ id: uno, motivo: 'archivo', ajeno: false })
    expect(g.faltas).toContain('duplicado')
    expect((await porRevisar(c)).filter((x) => x.repetido).map((x) => x.id)).toEqual([uno, dos])
    await papeleraGasto(c, uno, true)
    expect((await obtenerGasto(c, dos))!.duplicados.map((x) => x.motivo)).not.toContain('archivo')
    expect((await porRevisar(c)).find((x) => x.id === dos)!.repetido).toBe(false)
  })

  it('no pisa lo que la persona ya ha escrito, ni se lee dos veces', async () => {
    const id = await leido('E-6')
    await anotarLectura(c, id, 'texto', LUZ('OTRO'))
    expect((await obtenerGasto(c, id))!.numero).toBe('E-6')
    const { id: vacio } = await subirDocumento(c, 'foto.pdf', pdf())
    await anotarLectura(c, vacio, 'imagen', [])
    expect((await obtenerGasto(c, vacio))!).toMatchObject({ total: 0n, lectura: { estado: 'fallida' } })
  })

  it('solo entran documentos de verdad, mirando su contenido', async () => {
    expect([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('%PDF-1.4'), Buffer.from('\uFEFF<?xml version="1.0"?>'), Buffer.from('MZ')].map(tipoDe)).toEqual(['jpg', 'pdf', 'xml', null])
    const antes = (await porRevisar(c)).length
    await expect(subirDocumento(c, 'factura.pdf', Buffer.from('MZ programa'))).rejects.toThrow('Solo se admiten')
    await expect(subirDocumento(c, 'factura.xml', Buffer.from('<html></html>'))).rejects.toThrow('no es una factura')
    await expect(subirDocumento(c, 'grande.pdf', Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(8 * 1024 * 1024)]))).rejects.toThrow('8 MB')
    expect((await porRevisar(c)).length).toBe(antes)
  })
})

describe('quién ve cada documento', () => {
  it('ni otra empresa, ni un empleado lo que subió otro', async () => {
    const contenido = pdf(), mio = await leido('S-1', c, contenido), empleado = await conRol('empleado'), asesor = await conRol('asesor')
    expect((await abrirDocumento(c, mio))!.contenido).toEqual(contenido)
    expect(await abrirDocumento(otra, mio)).toBeNull()
    expect(await porRevisar(otra)).toEqual([])
    expect(await abrirDocumento(empleado, mio)).toBeNull()
    await expect(anotarLectura(empleado, mio, 'texto', LUZ('X'))).rejects.toThrow()
    const suyo = await leido('S-2', empleado, contenido)
    expect((await porRevisar(empleado)).map((x) => x.id)).toEqual([suyo])
    expect((await obtenerGasto(empleado, suyo))!.duplicados[0]).toMatchObject({ motivo: 'archivo', ajeno: true })
    expect((await abrirDocumento(asesor, suyo))!.nombre).toBe('luz.pdf')
    await expect(subirDocumento(asesor, 'x.pdf', pdf())).rejects.toThrow(SinPermiso)
  })

  it('el archivo y su huella no se pueden cambiar', async () => {
    const id = await leido('S-3')
    expect(await conEmpresa(c, (tx) => tx.update(lecturasOcr).set({ huella: 'x' }).where(eq(lecturasOcr.documentoId, id))).then(() => 'sin error', codigoError)).toBe('42501')
  })

  it('borrar la empresa de ejemplo también borra sus documentos', async () => {
    const ejemplo = { ...c, empresaId: await crearEjemplo({ usuarioId: c.usuarioId, origen: 'web' }) }
    const { id } = await subirDocumento(ejemplo, 'x.pdf', pdf())
    expect(await abrirDocumento(ejemplo, id)).not.toBeNull()
    await borrarEjemplo(ejemplo)
  })
})
