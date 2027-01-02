import { randomUUID } from 'node:crypto'
import { and, asc, eq, isNull, sql } from 'drizzle-orm'
import type { Contexto, Tx } from '@/db/conexion'
import { contactos, lecturasOcr } from '@/db/esquema'
import { almacen, huellaDe } from '@/modulos/archivos/almacen'
import { bloquear, empresaDe, escribirGasto, habitualDe } from '@/modulos/compras/servicio'
import { adivinarCuenta } from '@/modulos/compras/cuentas'
import { subcuenta } from '@/modulos/contabilidad/calculo'
import { nombresDeCuentas } from '@/modulos/contabilidad/servicio'
import { hoy, sumarDias } from '@/modulos/dinero/fechas'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conGastos } from '@/modulos/permisos/servicio'
import { impuestosDe } from '@/modulos/ventas/comun'
import { t } from '@/textos'
import { leerTexto } from './lector'
import type { Duda, Leido, LineaTexto, ModoLectura, TipoArchivo } from './tipos'
import { leerXml } from './xml'

export const TOPE = 8 * 1024 * 1024
const claveDe = (c: Contexto, id: string) => `gastos/${c.empresaId}/${id}`

/** Por su contenido, no por su nombre: lo que no sea un documento de verdad no entra. */
export function tipoDe(b: Buffer): TipoArchivo | null {
  const empieza = (...x: number[]) => x.every((v, i) => b[i] === v)
  if (b.subarray(0, 1024).includes('%PDF-')) return 'pdf'
  if (empieza(0xff, 0xd8, 0xff)) return 'jpg'
  if (empieza(0x89, 0x50, 0x4e, 0x47)) return 'png'
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp'
  return /^(?:\uFEFF|\xEF\xBB\xBF)?\s*<[?!a-z]/i.test(b.subarray(0, 200).toString('latin1')) || empieza(0xff, 0xfe, 0x3c) ? 'xml' : null
}

/** Guarda el archivo y abre un borrador de gasto con él. Una factura electrónica queda ya leída; lo demás lo lee después el navegador. */
export async function subirDocumento(c: Contexto, nombre: string, contenido: Buffer) {
  await conGastos(c, 'cambiar', async () => {})
  if (!contenido.length) throw new NoSePuede(t('escaner.vacio'))
  if (contenido.length > TOPE) throw new NoSePuede(t('escaner.grande'))
  const tipo = tipoDe(contenido)
  if (!tipo) throw new NoSePuede(t('escaner.tipoMal'))
  const nif = await conGastos(c, 'cambiar', async (tx) => (await empresaDe(tx, c)).nif), xml = tipo === 'xml' ? await leerXml(contenido, nif) : null
  const limpio = nombre.normalize('NFC').replace(/[\p{Cc}\p{Cf}/\\:*?"<>|]/gu, '_').trim().slice(-150) || t('escaner.documento'), lecturaId = randomUUID()
  // Primero el archivo: si algo falla después, sobra un archivo, pero nunca falta el de un gasto
  await almacen.guardar(claveDe(c, lecturaId), contenido)
  return conGastos(c, 'cambiar', async (tx) => {
    const id = await escribirGasto(tx, c, null, { clase: 'factura', contactoId: null, numero: null, fecha: hoy(), vence: null, regimen: 'nacional', conDatos: true, retencion: null, cuotaRetencion: 0n, total: 0n, pagadoMedio: null, empleadoId: null, tarjetaId: null, pagadoFecha: null, noDuplicado: false, notas: null, lineas: [] })
    await tx.insert(lecturasOcr).values({ id: lecturaId, empresaId: c.empresaId, documentoId: id, nombre: limpio, tipo, bytes: contenido.length, huella: huellaDe(contenido) })
    if (xml) await rellenar(tx, c, id, xml, xml.modo, contenido.toString('utf8').replace(/<[^>]*>/g, ' '))
    return { id, tipo, leido: !!xml }
  })
}

/** Lo que el navegador ha reconocido en la foto o el PDF. Solo rellena un gasto que nadie ha tocado; sin texto, queda para rellenar a mano. */
export const anotarLectura = (c: Contexto, id: string, modo: 'texto' | 'imagen', lineas: LineaTexto[]) => conGastos(c, 'cambiar', async (tx, soloMios) => {
  const d = await bloquear(tx, c, id, soloMios)
  const [l] = await tx.select().from(lecturasOcr).where(eq(lecturasOcr.documentoId, id))
  if (!l || l.estado !== 'pendiente') return
  const e = await empresaDe(tx, c), texto = lineas.map((x) => x.texto).join('\n')
  const leido = (texto.match(/[\p{L}\d]/gu)?.length ?? 0) >= 12 ? leerTexto(lineas, { nif: e.nif, nombre: e.razonSocial }) : null
  if (!leido || d.estado !== 'borrador' || d.total || d.contactoId || d.numero) { await tx.update(lecturasOcr).set({ estado: leido ? 'leida' : 'fallida', modo, leidoEn: new Date() }).where(eq(lecturasOcr.id, l.id)); return }
  await rellenar(tx, c, id, leido, modo, texto)
})

/** Propone el gasto entero en su borrador. Nunca lo confirma ni da de alta al proveedor: eso lo hace la persona. */
async function rellenar(tx: Tx, c: Contexto, id: string, x: Leido, modo: ModoLectura, texto: string) {
  const dudas = new Set<Duda>(x.dudas), empresa = await empresaDe(tx, c)
  let k: typeof contactos.$inferSelect | undefined
  for (const nif of x.nifs) k ??= (await tx.select().from(contactos).where(and(eq(contactos.empresaId, c.empresaId), eq(contactos.nif, nif), isNull(contactos.eliminadoEn))).orderBy(asc(contactos.creadoEn)).limit(1))[0]
  const nombre = x.proveedor?.nombre
  if (!k && !x.nifs.length && nombre) {
    k = (await tx.select().from(contactos).where(and(eq(contactos.empresaId, c.empresaId), isNull(contactos.eliminadoEn), sql`sin_tildes(${contactos.razonSocial}) = sin_tildes(${nombre})`)).limit(1))[0]
    dudas.add('proveedor')
  }
  // Un NIF que ya es de un contacto no deja dudas de quién es
  else if (k) dudas.delete('proveedor')
  const habitual = k ? await habitualDe(tx, c, k.id) : null, propuesta = habitual ? null : adivinarCuenta(`${nombre ?? ''}\n${texto}`)
  const cuenta = habitual?.cuenta ?? (propuesta ? subcuenta(propuesta, empresa.longitudCuenta) : ''), vale = cuenta && (await nombresDeCuentas(tx, empresa, [cuenta])).has(cuenta)
  if (!habitual && vale) dudas.add('cuenta')
  const fecha = x.fecha ?? hoy(), impuestos = await impuestosDe(tx, fecha), clave = x.retencionPct && [...impuestos.values()].find((i) => i.clase === 'retencion' && Number(i.porcentaje) === Number(x.retencionPct))?.clave
  if (x.cuotaRetencion && !clave) dudas.add('retencion')
  const regimen = x.regimen === 'nacional' && habitual && habitual.regimen !== 'nacional' && x.lineas.every((l) => !l.cuota) ? habitual.regimen : x.regimen
  await escribirGasto(tx, c, id, {
    clase: x.clase, contactoId: k?.id ?? null, numero: x.numero?.slice(0, 60) ?? null, fecha, vence: x.clase === 'tique' ? null : x.vence ?? sumarDias(fecha, k?.diasVencimiento ?? 0), regimen, conDatos: x.conDatos,
    retencion: clave || null, cuotaRetencion: clave ? x.cuotaRetencion : 0n, total: x.total, pagadoMedio: x.pagado, empleadoId: null, tarjetaId: null, pagadoFecha: x.pagado && fecha, noDuplicado: false, notas: null,
    lineas: (x.lineas.length ? x.lineas : [{ base: 0n, iva: 'iva21', cuota: 0n }]).map((l) => ({ ...l, concepto: '', cuenta: vale ? cuenta : '', deduciblePct: habitual?.deduciblePct ?? '100', etiquetas: [] })),
  })
  await tx.update(lecturasOcr).set({ estado: 'leida', modo, proveedor: k ? null : x.proveedor, dudas: [...dudas], leidoEn: new Date() }).where(eq(lecturasOcr.documentoId, id))
}

export const abrirDocumento = async (c: Contexto, gastoId: string) => {
  const l = await conGastos(c, 'ver', async (tx, soloMios) => (await tx.select({ id: lecturasOcr.id, nombre: lecturasOcr.nombre, tipo: lecturasOcr.tipo, huella: lecturasOcr.huella }).from(lecturasOcr)
    .where(and(eq(lecturasOcr.empresaId, c.empresaId), eq(lecturasOcr.documentoId, gastoId), soloMios ? sql`exists (select 1 from documentos_compra d where d.id = ${lecturasOcr.documentoId} and d.creado_por = ${c.usuarioId})` : undefined)))[0])
  const contenido = l && await almacen.leer(claveDe(c, l.id))
  if (!l || !contenido) return null
  if (huellaDe(contenido) !== l.huella) throw new Error(`El documento ${l.id} no es el que se guardó`)
  return { nombre: l.nombre, tipo: l.tipo, contenido }
}
export const borrarDocumentos = (empresaId: string) => almacen.vaciar(`gastos/${empresaId}`)

export type PorRevisar = { id: string; nombre: string; estado: 'pendiente' | 'leida' | 'fallida'; tipo: TipoArchivo; dudas: Duda[]; proveedor: string | null; fecha: string; total: bigint; repetido: boolean }
/** Lo escaneado que espera a que alguien lo confirme, en el orden en que se subió. */
export const porRevisar = (c: Contexto, tope = 100) => conGastos(c, 'ver', async (tx, soloMios) => (await tx.execute<Omit<PorRevisar, 'total'> & { total: string }>(sql`
  select d.id, l.nombre, l.estado, l.tipo, l.dudas, coalesce(k.razon_social, nullif(l.proveedor ->> 'nombre', '')) as proveedor, d.fecha, d.total,
    exists (select 1 from lecturas_ocr o join documentos_compra e on e.id = o.documento_id where o.empresa_id = l.empresa_id and o.huella = l.huella and o.id <> l.id and e.eliminado_en is null) as repetido
  from lecturas_ocr l join documentos_compra d on d.id = l.documento_id left join contactos k on k.id = d.contacto_id
  where l.empresa_id = ${c.empresaId} and d.estado = 'borrador' and d.eliminado_en is null ${soloMios ? sql`and d.creado_por = ${c.usuarioId}` : sql``}
  order by l.creado_en, l.id limit ${tope}`)).rows.map((x): PorRevisar => ({ ...x, total: BigInt(x.total) })))
