import { eq } from 'drizzle-orm'
import nodemailer from 'nodemailer'
import { entorno } from '@/config/entorno'
import type { Contexto } from '@/db/conexion'
import { correoEmpresa } from '@/db/esquema'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conPermiso } from '@/modulos/permisos/servicio'
import { t } from '@/textos'
import { cifrar, descifrar } from './cifrado'
import type { DatosCorreo } from './esquema'

type Cuenta = { direccion: string; nombre: string; servidor: string; puerto: number; usuario: string; clave: string }
export type Mensaje = { para: string[]; copia?: boolean; asunto: string; texto: string; adjuntos?: { nombre: string; contenido: Buffer; tipo: string }[] }

/** Sin la contraseña, que nunca sale del servidor. */
export const obtenerCorreo = (c: Contexto) => conPermiso(c, 'ventas', 'ver', async (tx) => {
  const [r] = await tx.select({ direccion: correoEmpresa.direccion, nombre: correoEmpresa.nombre, servidor: correoEmpresa.servidor, puerto: correoEmpresa.puerto, usuario: correoEmpresa.usuario }).from(correoEmpresa).where(eq(correoEmpresa.empresaId, c.empresaId))
  return r ?? null
})

/** Solo se usa el servidor de esta persona si la conexión va cifrada: 465 desde el principio, los demás con STARTTLS. */
function abrir(x: Cuenta) {
  if (entorno.demostracion) throw new NoSePuede(t('correo.demostracion'))
  const local = x.servidor === 'localhost'
  return nodemailer.createTransport({
    host: x.servidor, port: x.puerto, secure: x.puerto === 465, requireTLS: !local, ignoreTLS: local, auth: { user: x.usuario, pass: x.clave },
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 30_000, disableFileAccess: true, disableUrlAccess: true,
  })
}

/** Lo que ha fallado, dicho para quien no sabe de correo. */
function explicar(e: unknown): never {
  if (e instanceof NoSePuede) throw e
  const { code = '', responseCode = 0 } = e as { code?: string; responseCode?: number }
  console.error('Correo:', code, responseCode, (e as Error).message)
  if (code === 'EAUTH') throw new NoSePuede(t('correo.malaClave'), 'claveCorreo')
  if (code === 'EENVELOPE' || (responseCode >= 500 && code !== 'ECONNECTION')) throw new NoSePuede(t('correo.rechazado'))
  if (['EDNS', 'ECONNECTION', 'ESOCKET', 'ETIMEDOUT', 'ETLS', 'ENOTFOUND', 'ECONNREFUSED'].includes(code)) throw new NoSePuede(t('correo.sinConexion'))
  throw new NoSePuede(t('correo.fallo'))
}

const cuentaGuardada = (c: Contexto) => conPermiso(c, 'ventas', 'cambiar', async (tx): Promise<Cuenta> => {
  const [r] = await tx.select().from(correoEmpresa).where(eq(correoEmpresa.empresaId, c.empresaId))
  if (!r) throw new NoSePuede(t('correo.sinCuenta'))
  const clave = descifrar(r.claveCifrada, c.empresaId)
  if (clave === null) throw new NoSePuede(t('correo.claveIlegible'))
  return { ...r, clave }
})

/** Entra en la cuenta antes de guardarla: así no se descubre que está mal al enviar la primera factura. */
export async function guardarCorreo(c: Contexto, d: DatosCorreo) {
  const antes = await conPermiso(c, 'ajustes', 'cambiar', async (tx) => (await tx.select().from(correoEmpresa).where(eq(correoEmpresa.empresaId, c.empresaId)))[0])
  // Con otro servidor u otro usuario no se manda la contraseña de antes
  const misma = antes && antes.servidor === d.servidor && antes.usuario === d.usuario
  const clave = d.clave || (misma ? descifrar(antes.claveCifrada, c.empresaId) : null)
  if (!clave) throw new NoSePuede(t('correo.faltaClave'), 'claveCorreo')
  const { clave: _, ...datos } = d
  void _
  const correo = abrir({ ...datos, clave })
  await correo.verify().catch(explicar).finally(() => correo.close())
  const valores = { ...datos, claveCifrada: d.clave || !antes ? cifrar(clave, c.empresaId) : antes.claveCifrada, actualizadoEn: new Date() }
  await conPermiso(c, 'ajustes', 'cambiar', (tx) => tx.insert(correoEmpresa).values({ empresaId: c.empresaId, ...valores }).onConflictDoUpdate({ target: correoEmpresa.empresaId, set: valores }))
}

export const quitarCorreo = (c: Contexto) => conPermiso(c, 'ajustes', 'cambiar', async (tx) => { await tx.delete(correoEmpresa).where(eq(correoEmpresa.empresaId, c.empresaId)) })

export async function mandar(c: Contexto, m: Mensaje) {
  const cuenta = await cuentaGuardada(c), correo = abrir(cuenta)
  await correo.sendMail({
    from: { name: cuenta.nombre, address: cuenta.direccion }, to: m.para, bcc: m.copia ? cuenta.direccion : undefined, subject: m.asunto, text: m.texto,
    attachments: m.adjuntos?.map((a) => ({ filename: a.nombre, content: a.contenido, contentType: a.tipo })),
  }).catch(explicar).finally(() => correo.close())
}

/** Un mensaje a uno mismo, para ver cómo llega. */
export async function probarCorreo(c: Contexto) {
  await conPermiso(c, 'ajustes', 'cambiar', async () => {})
  const cuenta = await obtenerCorreo(c)
  if (!cuenta) throw new NoSePuede(t('correo.sinCuenta'))
  await mandar(c, { para: [cuenta.direccion], asunto: t('correo.pruebaAsunto'), texto: t('correo.pruebaTexto') })
  return cuenta.direccion
}
