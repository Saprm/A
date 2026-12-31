import type { AddressInfo } from 'node:net'
import { eq, sql } from 'drizzle-orm'
import { SMTPServer } from 'smtp-server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { bd, cerrarBd, conEmpresa, type Contexto } from '@/db/conexion'
import { correoEmpresa, historial, usuarios } from '@/db/esquema'
import { esquemaContacto } from '@/modulos/contactos/esquema'
import { abrirAdjunto, adjuntar, comprobarVies, crearCampo, guardarDireccion, guardarPersona, leerCampos, listarCampos, obtenerFicha, papeleraAdjunto, quitarCampo } from '@/modulos/contactos/ficha'
import { crearContacto, editarContacto, obtenerContacto } from '@/modulos/contactos/servicio'
import { cifrar, descifrar } from '@/modulos/correo/cifrado'
import { esquemaCorreo } from '@/modulos/correo/esquema'
import { guardarCorreo, obtenerCorreo, probarCorreo } from '@/modulos/correo/servicio'
import { hoy, sumarDias } from '@/modulos/dinero/fechas'
import { crearEmpresa } from '@/modulos/empresas/servicio'
import { esquemaEmail } from '@/modulos/envios/esquema'
import { mensajesFactura, mensajesPrevio } from '@/modulos/envios/mensajes'
import { anotarWhatsapp, destinatarios, enviarEmail, enviosDe, porRecordar } from '@/modulos/envios/servicio'
import { telefonoWhatsapp } from '@/modulos/envios/telefono'
import { esquemaPrevio } from '@/modulos/previos/esquema'
import { convertir, guardarPrevio, obtenerPrevio, terminarPrevio } from '@/modulos/previos/servicio'
import { crearPropietario } from '@/modulos/usuarios/servicio'
import { esquemaBorrador } from '@/modulos/ventas/esquema'
import { emitirFactura, guardarBorrador, listarSeries, obtenerFactura } from '@/modulos/ventas/servicio'

let c: Contexto, otra: Contexto, series: Record<string, string>, cliente: string, factura: string, puerto: number
const recibidos: { para: string[]; texto: string }[] = []
const CLAVE = 'abcdabcdabcdabcd'
// Un servidor de correo de mentira: guarda lo que llega y no manda nada
const servidor = new SMTPServer({
  authOptional: false, allowInsecureAuth: true, disabledCommands: ['STARTTLS'],
  onAuth: (a, _, listo) => (a.username === 'taller@prueba.es' && a.password === CLAVE ? listo(null, { user: 'x' }) : listo(new Error('mal'))),
  onRcptTo: (d, _, listo) => (d.address.startsWith('noexiste') ? listo(Object.assign(new Error('no existe'), { responseCode: 550 })) : listo()),
  onData: (flujo, s, listo) => { let texto = ''; flujo.on('data', (b: Buffer) => { texto += b.toString('latin1') }); flujo.on('end', () => { recibidos.push({ para: s.envelope.rcptTo.map((x) => x.address), texto }); listo() }) },
})
servidor.on('error', () => {})
const comun = { descuento: '0', preciosConIva: false, retencion: null, formaPago: 'transferencia', notas: '' } as const
const linea = { productoId: null, tipo: 'servicio', concepto: 'Mantenimiento', cantidad: '1', precio: '100', descuento: '0', iva: 'iva21' } as const
const cuenta = (clave: string) => ({ direccion: 'taller@prueba.es', nombre: 'Taller Ana', servidor: 'localhost', puerto, usuario: 'taller@prueba.es', clave })
const datos = (mas = {}) => esquemaEmail.parse({ clase: 'documento', para: 'lola@prueba.es, luis@prueba.es', asunto: 'Factura', texto: 'Hola:', copia: 'on', ...mas })
const formulario = (x: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(x)) f.set(k, v); return f }

beforeAll(async () => {
  await new Promise<void>((listo) => { servidor.listen(0, 'localhost', () => { puerto = (servidor.server.address() as AddressInfo).port; listo() }) })
  const [p] = await bd().select().from(usuarios).where(eq(usuarios.esPropietario, true))
  const usuarioId = p?.id ?? await crearPropietario({ nombre: 'Eva', email: 'eva@prueba.es', clave: 'una clave larga' })
  const empresa = { tipo: 'sl', nombreComercial: 'Taller Ana', nif: 'B12345674', direccion: 'Calle Mayor 1', codigoPostal: '28013', municipio: 'Madrid', provincia: 'Madrid', email: null, telefono: null } as const
  c = { usuarioId, origen: 'web', empresaId: await crearEmpresa({ usuarioId, origen: 'web' }, { ...empresa, razonSocial: 'Envíos SL' }) }
  otra = { ...c, empresaId: await crearEmpresa({ usuarioId, origen: 'web' }, { ...empresa, razonSocial: 'Otra SL' }) }
  series = Object.fromEntries((await listarSeries(c)).map((s) => [s.clase, s.id]))
  cliente = await crearContacto(c, esquemaContacto.parse({ esCliente: 'on', tipo: 'empresa', razonSocial: 'Bar Lola', nif: 'B12345674', direccion: 'Calle 2', codigoPostal: '28014', municipio: 'Madrid', provincia: 'Madrid', email: 'bar@prueba.es', telefono: '600 11 22 33' }))
  factura = await guardarBorrador(c, null, esquemaBorrador.parse({ ...comun, contactoId: cliente, serieId: series.factura, fecha: sumarDias(hoy(), -40), fechaOperacion: null, plazos: [{ dias: 30, pct: '100' }], lineas: [linea] }))
})
afterAll(async () => { await new Promise<void>((listo) => { servidor.close(() => listo()) }); await cerrarBd() })

describe('correo', () => {
  it('no guarda una cuenta en la que no puede entrar, y guarda cifrada la que sí', async () => {
    await expect(guardarCorreo(c, cuenta('mala'))).rejects.toThrow('no acepta')
    expect(await obtenerCorreo(c)).toBeNull()
    await expect(guardarCorreo(c, { ...cuenta(CLAVE), puerto: 1 })).rejects.toThrow('No se puede conectar')
    await guardarCorreo(c, cuenta(CLAVE))
    expect(JSON.stringify(await obtenerCorreo(c))).not.toContain('clave')
    const [fila] = await conEmpresa(c, (tx) => tx.select().from(correoEmpresa))
    expect(fila!.claveCifrada).not.toContain(CLAVE)
    expect(descifrar(fila!.claveCifrada, c.empresaId)).toBe(CLAVE)
    // En otra empresa no se abre
    expect(descifrar(fila!.claveCifrada, otra.empresaId)).toBeNull()
    expect(cifrar(CLAVE, c.empresaId)).not.toBe(cifrar(CLAVE, c.empresaId))
    // Sin escribirla otra vez se conserva, salvo que cambie el usuario
    await guardarCorreo(c, { ...cuenta(''), nombre: 'Taller' })
    await expect(guardarCorreo(c, { ...cuenta(''), usuario: 'otro' })).rejects.toThrow('Escribe la contraseña')
    const suyo = await conEmpresa(c, (tx) => tx.select().from(historial).where(eq(historial.entidad, 'correo_empresa')))
    expect(suyo.length).toBeGreaterThan(1)
    expect(JSON.stringify(suyo.map((x) => x.cambios))).not.toContain(fila!.claveCifrada)
    expect(await probarCorreo(c)).toBe('taller@prueba.es')
    expect(recibidos.at(-1)!.para).toEqual(['taller@prueba.es'])
  })

  it('entiende los datos de Gmail y exige conexión cifrada a los demás', () => {
    const base = { direccion: 'a@gmail.com', nombre: 'Ana', claveCorreo: 'abcd efgh ijkl mnop' }
    expect(esquemaCorreo.parse({ proveedor: 'gmail', ...base })).toMatchObject({ servidor: 'smtp.gmail.com', puerto: 465, usuario: 'a@gmail.com', clave: 'abcdefghijklmnop' })
    for (const servidor of ['localhost', '', '127.0.0.1', 'smtp']) expect(esquemaCorreo.safeParse({ proveedor: 'otro', ...base, servidor }).success).toBe(false)
  })
})

describe('envíos', () => {
  it('un borrador no se envía, y una factura llega con su PDF', async () => {
    await expect(enviarEmail(c, { de: 'factura', id: factura }, datos())).rejects.toThrow('terminado')
    await emitirFactura(c, factura)
    const antes = recibidos.length
    await enviarEmail(c, { de: 'factura', id: factura }, datos())
    expect(recibidos.length).toBe(antes + 1)
    const m = recibidos.at(-1)!
    expect(m.para.sort()).toEqual(['lola@prueba.es', 'luis@prueba.es', 'taller@prueba.es'])
    expect(m.texto).toContain('application/pdf')
    expect(m.texto).toContain('JVBERi') // %PDF en base64
    expect(m.texto).not.toMatch(/^Bcc:/im)
    expect(await enviosDe(c, { de: 'factura', id: factura })).toMatchObject([{ canal: 'email', clase: 'documento', para: 'lola@prueba.es, luis@prueba.es' }])
    // Lo que el servidor rechaza no se apunta como enviado
    await expect(enviarEmail(c, { de: 'factura', id: factura }, datos({ para: 'noexiste@prueba.es', copia: undefined }))).rejects.toThrow('rechazado')
    expect(await enviosDe(c, { de: 'factura', id: factura })).toHaveLength(1)
    await expect(enviarEmail(otra, { de: 'factura', id: factura }, datos())).rejects.toThrow()
  })

  it('propone recordar lo vencido, con otro texto la segunda vez, y no envía nada solo', async () => {
    const f = (await obtenerFactura(c, factura))!
    expect((await porRecordar(c)).map((x) => x.id)).toEqual([factura])
    const antes = recibidos.length, uno = mensajesFactura(f, hoy(), []).recordatorio!
    expect(uno.email).toContain('hace 10 días')
    expect(uno.email).toContain('121,00 €')
    expect(recibidos.length).toBe(antes)
    await enviarEmail(c, { de: 'factura', id: factura }, datos({ clase: 'recordatorio', asunto: uno.asunto, texto: uno.email }))
    expect(await porRecordar(c)).toEqual([])
    const dos = mensajesFactura(f, hoy(), await enviosDe(c, { de: 'factura', id: factura })).recordatorio!
    expect(dos.email).toContain('enviamos un recordatorio')
    // Sin nada vencido no hay recordatorio
    expect(mensajesFactura({ ...f, vence: hoy() }, hoy(), []).recordatorio).toBeNull()
    expect(mensajesFactura({ ...f, pendiente: 0n }, hoy(), []).recordatorio).toBeNull()
  })

  it('WhatsApp queda anotado, con el teléfono bien escrito', async () => {
    expect(telefonoWhatsapp('600 11 22 33')).toBe('34600112233')
    expect(telefonoWhatsapp('+49 1512 3456789')).toBe('4915123456789')
    expect(telefonoWhatsapp('0034 600112233')).toBe('34600112233')
    for (const mal of ['', '123', '1512 3456789', 'abc']) expect(telefonoWhatsapp(mal)).toBeNull()
    await anotarWhatsapp(c, { de: 'factura', id: factura }, { clase: 'documento', para: '34600112233', texto: 'Hola' })
    expect((await enviosDe(c, { de: 'factura', id: factura }))[0]).toMatchObject({ canal: 'whatsapp', para: '+34600112233' })
  })

  it('lo enviado no se puede cambiar ni borrar', async () => {
    for (const orden of [sql`update envios set para = 'x'`, sql`delete from envios`]) await expect(conEmpresa(c, (tx) => tx.execute(orden))).rejects.toThrow()
  })

  it('no admite direcciones mal escritas ni asuntos con saltos de línea', () => {
    for (const mal of [{ para: '' }, { para: 'lola' }, { para: 'a@b.es, otra' }, { asunto: 'Hola\nBcc: x@y.es' }, { texto: ' ' }]) expect(esquemaEmail.safeParse({ clase: 'documento', para: 'a@b.es', asunto: 'x', texto: 'y', ...mal }).success).toBe(false)
  })
})

describe('ficha del contacto', () => {
  it('quien recibe los documentos sale ya elegido', async () => {
    expect((await destinatarios(c, cliente)).emails).toMatchObject([{ email: 'bar@prueba.es', marcado: true }])
    await guardarPersona(c, cliente, null, { nombre: 'Lola', cargo: 'Gerente', email: 'lola@prueba.es', telefono: null, recibe: true })
    expect((await destinatarios(c, cliente)).emails).toMatchObject([{ email: 'lola@prueba.es', marcado: true }, { email: 'bar@prueba.es', marcado: false }])
    await expect(guardarPersona(otra, cliente, null, { nombre: 'X', cargo: null, email: null, telefono: null, recibe: false })).rejects.toThrow('ya no existe')
    expect((await obtenerFicha(otra, cliente)).personas).toEqual([])
  })

  it('la dirección de entrega pasa del pedido al albarán y no cambia después', async () => {
    const d = { nombre: 'Almacén', direccion: 'Polígono Sur 5', codigoPostal: '28901', municipio: 'Getafe', provincia: 'Madrid', pais: 'ES' }
    await guardarDireccion(c, cliente, null, d)
    const [suya] = (await obtenerFicha(c, cliente)).direcciones
    const pedido = await guardarPrevio(c, null, esquemaPrevio.parse({ ...comun, clase: 'pedido', contactoId: cliente, serieId: series.pedido, fecha: hoy(), fechaLimite: null, plazos: [{ dias: 0, pct: '100' }], lineas: [linea], direccionId: suya!.id }))
    await terminarPrevio(c, pedido)
    await guardarDireccion(c, cliente, suya!.id, { ...d, direccion: 'Otra calle' })
    expect((await obtenerPrevio(c, pedido))!.entrega).toEqual(d)
    const albaran = await convertir(c, [pedido], 'albaran')
    expect((await obtenerPrevio(c, albaran.id))!.entrega).toMatchObject({ direccion: 'Otra calle' })
    await terminarPrevio(c, albaran.id)
    const m = mensajesPrevio((await obtenerPrevio(c, albaran.id))!)
    expect(m.documento.email).toContain('Adjunto el albarán')
    await enviarEmail(c, { de: 'previo', id: albaran.id }, datos())
    expect(await enviosDe(c, { de: 'previo', id: albaran.id })).toHaveLength(1)
  })

  it('guarda archivos, los devuelve iguales y los recupera de la papelera', async () => {
    const contenido = Buffer.from('contrato firmado'), id = await adjuntar(c, cliente, '../../mal/contrato año.pdf', contenido)
    const a = await abrirAdjunto(c, cliente, id)
    expect(a!.contenido.equals(contenido)).toBe(true)
    expect(a!.nombre).not.toMatch(/[/\\]/)
    expect(await abrirAdjunto(otra, cliente, id)).toBeNull()
    await papeleraAdjunto(c, cliente, id, true)
    expect((await obtenerFicha(c, cliente)).adjuntos[0]!.eliminadoEn).not.toBeNull()
    await papeleraAdjunto(c, cliente, id, false)
    expect((await obtenerFicha(c, cliente)).adjuntos[0]!.eliminadoEn).toBeNull()
    await expect(adjuntar(c, cliente, 'grande', Buffer.alloc(8 * 1024 * 1024 + 1))).rejects.toThrow('8 MB')
  })

  it('campos propios: se revisan, se guardan y al quitarlos desaparecen', async () => {
    await crearCampo(c, { nombre: 'Número de socio', tipo: 'numero' })
    await crearCampo(c, { nombre: 'Alta', tipo: 'fecha' })
    await expect(crearCampo(c, { nombre: 'Alta', tipo: 'texto' })).rejects.toThrow('Ya hay')
    const [socio, alta] = await listarCampos(c)
    expect(Object.keys((await leerCampos(c, formulario({ [`campo_${socio!.id}`]: 'abc', [`campo_${alta!.id}`]: '2026-02-31' }))).errores)).toHaveLength(2)
    const { valores } = await leerCampos(c, formulario({ [`campo_${socio!.id}`]: '1.234,5', campo_inventado: 'x' }))
    expect(valores).toEqual({ [socio!.id]: '1234.5' })
    await editarContacto(c, cliente, { campos: valores })
    await quitarCampo(c, socio!.id)
    expect((await obtenerContacto(c, cliente))!.campos).toEqual({})
  })

  it('VIES: guarda un sí o un no claros, y nada si el registro no contesta', async () => {
    const aleman = await crearContacto(c, esquemaContacto.parse({ esCliente: 'on', tipo: 'empresa', razonSocial: 'Berlin GmbH', pais: 'GR', nif: 'EL123456789' }))
    const responder = (cuerpo: object, ok = true) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(cuerpo), { status: ok ? 200 : 503 })))
    try {
      responder({ isValid: false, userError: 'MS_UNAVAILABLE' })
      await expect(comprobarVies(c, aleman)).rejects.toThrow('no contesta')
      responder({}, false)
      await expect(comprobarVies(c, aleman)).rejects.toThrow('no contesta')
      expect((await obtenerContacto(c, aleman))!.viesEn).toBeNull()
      responder({ isValid: true, userError: 'VALID', name: 'BERLIN GMBH' })
      await comprobarVies(c, aleman)
      expect(vi.mocked(fetch).mock.calls[0]![0]).toBe('https://ec.europa.eu/taxation_customs/vies/rest-api/ms/EL/vat/123456789')
      expect(await obtenerContacto(c, aleman)).toMatchObject({ viesValido: true, viesNombre: 'BERLIN GMBH', viesNif: 'EL123456789' })
      responder({ isValid: false, userError: 'INVALID' })
      expect(await comprobarVies(c, aleman)).toEqual({ valido: false, nombre: null })
    } finally {
      vi.unstubAllGlobals()
    }
    await expect(comprobarVies(c, cliente)).rejects.toThrow('otros países')
  })
})
