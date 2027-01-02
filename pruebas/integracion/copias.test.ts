import fs from 'node:fs/promises'
import path from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { randomBytes } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { entorno } from '@/config/entorno'
import { bd, cerrarBd, conEmpresa } from '@/db/conexion'
import { correoEmpresa, usuarios } from '@/db/esquema'
import { conDueno } from '@/db/migrar'
import { agruparClave } from '@/modulos/copias/calculo'
import { restaurar } from '@/modulos/copias/restaurar'
import { abrirCopia, avisosCopias, carpetaCopias, copiaDelDia, ErrorCarpeta, guardarSegundaUbicacion, hacerCopia, listarCopias } from '@/modulos/copias/servicio'
import { cifrar, descifrar } from '@/modulos/correo/cifrado'
import type { DatosEmpresa } from '@/modulos/empresas/esquema'
import { crearEmpresa, editarEmpresa, obtenerEmpresa } from '@/modulos/empresas/servicio'
import { listarHistorial } from '@/modulos/historial/servicio'
import { listarCuentas } from '@/modulos/contabilidad/servicio'
import { crearEjemplo, mesesDeAntes } from '@/modulos/ejemplo/servicio'
import { listarGastos } from '@/modulos/compras/servicio'
import { listarEmpleados } from '@/modulos/empleados/servicio'
import { abrirDocumento, subirDocumento } from '@/modulos/escaner/servicio'
import { listarRecurrentes } from '@/modulos/recurrentes/servicio'
import { comprobarCadena } from '@/modulos/facturacion/servicio'
import { pdfFactura } from '@/modulos/ventas/pdf'
import { listarFacturas, obtenerFactura } from '@/modulos/ventas/servicio'
import { crearPropietario } from '@/modulos/usuarios/servicio'

const datos = (razonSocial: string): DatosEmpresa => ({ tipo: 'sl', razonSocial, nombreComercial: null, nif: null, direccion: null, codigoPostal: null, municipio: null, provincia: null, email: null, telefono: null })
let c: { usuarioId: string; empresaId: string; origen: 'web' }
let otra: string
const adjunto = () => path.join(entorno.datos, 'archivos/2026/recibo ñ.txt')

beforeAll(async () => {
  const [p] = await bd().select().from(usuarios).where(eq(usuarios.esPropietario, true))
  const usuarioId = p?.id ?? await crearPropietario({ nombre: 'Eva', email: 'eva@prueba.es', clave: 'una clave larga' })
  c = { usuarioId, origen: 'web', empresaId: await crearEmpresa({ usuarioId, origen: 'web' }, datos('Antes SL')) }
  otra = path.join(entorno.datos, 'disco externo')
  await fs.mkdir(otra)
  await fs.mkdir(path.dirname(adjunto()), { recursive: true })
  await fs.writeFile(adjunto(), 'original')
})
afterAll(cerrarBd)

it('avisa de lo que falta y comprueba la segunda carpeta', async () => {
  expect(await avisosCopias()).toEqual(['sin_copias', 'sin_segunda', 'clave_sin_guardar'])
  await expect(guardarSegundaUbicacion('Copias')).rejects.toThrow(ErrorCarpeta)
  await expect(guardarSegundaUbicacion(carpetaCopias())).rejects.toThrow('misma')
  await expect(guardarSegundaUbicacion('/no/existe')).rejects.toThrow('sin_acceso')
  await guardarSegundaUbicacion(otra)
})

it('hace la copia del día una sola vez, también en la segunda carpeta', async () => {
  const r = await copiaDelDia()
  expect(r).toMatchObject({ segunda: 'correcta' })
  expect(await copiaDelDia()).toBeNull()
  expect(await fs.readdir(otra)).toEqual([r!.archivo])
  expect((await fs.readdir(entorno.datos)).filter((f) => f.startsWith('temporal'))).toEqual([])
  expect(await listarCopias()).toMatchObject([{ archivo: r!.archivo, correcta: true, segunda: 'correcta' }])
})

it('si el disco externo no está, la copia se hace igual y se avisa', async () => {
  await fs.rename(otra, `${otra}-fuera`)
  expect((await hacerCopia('manual')).segunda).toBe('error')
  expect(await avisosCopias()).toContain('segunda_fallida')
  await fs.rename(`${otra}-fuera`, otra)
})

it('un fallo queda anotado y se avisa', async () => {
  process.env.PG_BIN = '/no/existe'
  await expect(hacerCopia('automatica')).rejects.toThrow('No se encuentra pg_dump')
  process.env.PG_BIN = ''
  expect(await avisosCopias()).toContain('ultima_fallida')
  expect((await listarCopias())[0]).toMatchObject({ correcta: false })
})

it('la descarga no permite salirse de la carpeta', async () => {
  expect(await abrirCopia('../../.env.pruebas')).toBeNull()
  expect(await abrirCopia('..%2F.env')).toBeNull()
})

it('restaura datos, archivos, historial y secreto, y conserva lo que había', async () => {
  await conEmpresa(c, (tx) => tx.insert(correoEmpresa).values({ empresaId: c.empresaId, direccion: 'a@prueba.es', nombre: 'A', servidor: 'smtp.prueba.es', puerto: 465, usuario: 'a@prueba.es', claveCifrada: cifrar('clave del correo', c.empresaId) }))
  const copia = await hacerCopia('manual')
  const historialAntes = (await listarHistorial(c)).filas.length
  const secreto = entorno.secreto
  await editarEmpresa(c, datos('Después SL'))
  await fs.writeFile(adjunto(), 'cambiado')
  // Como si fuera otro ordenador, con otro secreto
  const cambiado = (await fs.readFile(process.env.CUADRA_ENV!, 'utf8')).replace(secreto, 'otro'.repeat(10))
  await fs.writeFile(process.env.CUADRA_ENV!, cambiado)
  process.env.BETTER_AUTH_SECRET = 'otro'.repeat(10)

  const r = await restaurar(copia.ruta, { clave: agruparClave(entorno.claveCopias) })

  expect(r.reiniciar).toBe(true)
  expect(entorno.secreto).toBe(secreto)
  expect(await fs.readFile(process.env.CUADRA_ENV!, 'utf8')).toContain(secreto)
  expect(await fs.readFile(adjunto(), 'utf8')).toBe('original')
  // La contraseña del correo se sigue abriendo, como promete la pantalla
  const [correo] = await conEmpresa(c, (tx) => tx.select().from(correoEmpresa))
  expect(descifrar(correo!.claveCifrada, c.empresaId)).toBe('clave del correo')
  // El programa sigue funcionando sin reiniciarlo, con los mismos permisos
  expect((await obtenerEmpresa(c))?.razonSocial).toBe('Antes SL')
  expect((await listarHistorial(c)).filas).toHaveLength(historialAntes)
  await editarEmpresa(c, datos('Sigue SL'))
  expect(await bd().query.empresas.findMany()).toEqual([])
  // Lo anterior sigue ahí
  const anterior = new URL(entorno.bdDueno)
  anterior.pathname = `/${r.anterior}`
  const { rows } = await conDueno(anterior.toString(), (x) => x.query('select razon_social from empresas where id = $1', [c.empresaId]))
  expect(rows).toEqual([{ razon_social: 'Después SL' }])
  expect((await fs.readdir(carpetaCopias())).some((f) => f.includes('antes_de_restaurar'))).toBe(true)
})

it('restaura facturas, cobros, asientos, registros, PDF, gastos y sus documentos', async () => {
  const e = { ...c, empresaId: await crearEjemplo({ usuarioId: c.usuarioId, origen: 'web' }) }
  const foto = async () => ({ facturas: await listarFacturas(e, {}), gastos: await listarGastos(e, {}), personas: await listarEmpleados(e), recurrentes: await listarRecurrentes(e), cuentas: await listarCuentas(e, {}) })
  const contenido = Buffer.from('%PDF-1.7 documento inventado'), subido = (await subirDocumento(e, 'luz.pdf', contenido)).id
  const antes = await foto()
  expect([antes.gastos.cuantos, antes.personas.length, antes.recurrentes.length]).toEqual([13 + 2 * mesesDeAntes().length, 1, 1])
  const id = antes.facturas.filas.find((f) => f.codigo)!.id
  const pdf = await pdfFactura((await obtenerFactura(e, id))!)
  const ruta = path.join(entorno.datos, 'archivos/facturas', e.empresaId, `${id}.pdf`)
  const copia = await hacerCopia('manual')
  await fs.rm(ruta)
  await fs.rm(path.join(entorno.datos, 'archivos/gastos', e.empresaId), { recursive: true })
  expect(await abrirDocumento(e, subido)).toBeNull()
  await restaurar(copia.ruta)
  expect(await foto()).toEqual(antes)
  expect((await fs.readFile(ruta)).equals(pdf)).toBe(true)
  expect((await abrirDocumento(e, subido))!.contenido.equals(contenido)).toBe(true)
  expect(await comprobarCadena(e)).toMatchObject({ bien: true, registros: 16 + mesesDeAntes().length })
  const suma = antes.cuentas.reduce((n, x) => n + x.debe - x.haber, 0n)
  expect(suma).toBe(0n)
  // Sigue sin poderse tocar lo emitido
  await expect(conDueno(entorno.bdDueno, (x) => x.query('update documentos_venta set total = 1 where id = $1', [id]))).rejects.toThrow()
}, 30_000)

it('una copia dañada o con otra clave no toca nada', async () => {
  const copia = await hacerCopia('manual')
  const b = await fs.readFile(copia.ruta)
  b[b.length >> 1]! ^= 1
  const danada = path.join(entorno.datos, 'danada.cuadra')
  await fs.writeFile(danada, b)
  await expect(restaurar(danada)).rejects.toThrow('dañada')
  await expect(restaurar(copia.ruta, { clave: randomBytes(32).toString('hex') })).rejects.toThrow('clave')
  expect((await obtenerEmpresa(c))?.razonSocial).toBe('Sigue SL')
  const { rows } = await conDueno(entorno.bdDueno, (x) => x.query(`select 1 from pg_database where datname like '%\\_nueva\\_%'`))
  expect(rows).toEqual([])
})
