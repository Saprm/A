import { and, asc, count, desc, eq, gt } from 'drizzle-orm'
import { marca } from '@/config/marca'
import type { Contexto, Tx } from '@/db/conexion'
import { eventosFacturacion, registrosFacturacion } from '@/db/esquema'
import { siguiente } from '@/modulos/contabilidad/servicio'
import { conPermiso } from '@/modulos/permisos/servicio'
import type { Fiscal, GrupoIva } from '@/modulos/ventas/tipos'
import { fechaRegistro, huellaAlta, huellaEvento, importeRegistro, momentoConHuso, type DatosAlta } from './calculo'

/**
 * Registros de facturación preparados para Verifactu, sin enviar nada (fase 12).
 * Quien envíe los registros tendrá que cumplir esta interfaz. Hoy no hay ninguna.
 */
export interface EnvioRegistros { enviar(registros: { huella: string; datos: Record<string, unknown> }[]): Promise<void> }
export const envio: EnvioRegistros | null = null

const SISTEMA = { NombreSistemaInformatico: marca.nombre, Version: '1' }

async function anotarEvento(tx: Tx, empresaId: string, tipo: 'inicio' | 'cadena_correcta' | 'cadena_rota', detalle: string | null) {
  const secuencia = await siguiente(tx, empresaId, 'evento')
  const [ultimo] = await tx.select({ huella: eventosFacturacion.huella }).from(eventosFacturacion).where(eq(eventosFacturacion.empresaId, empresaId)).orderBy(desc(eventosFacturacion.secuencia)).limit(1)
  const e = { tipo, detalle, generadoEn: momentoConHuso(new Date()) }
  const anterior = ultimo?.huella ?? ''
  await tx.insert(eventosFacturacion).values({ empresaId, secuencia, ...e, huellaAnterior: anterior, huella: huellaEvento(e, anterior) })
}

/** Registro de alta de una factura recién emitida, encadenado con el anterior de la empresa. */
export async function registrarAlta(tx: Tx, empresaId: string, f: { id: string; codigo: string; fecha: string; fechaOperacion: string | null; base: bigint; cuotaIva: bigint; desglose: GrupoIva[]; emisor: Fiscal; cliente: Fiscal; descripcion: string }) {
  // El contador hace esperar a quien emita a la vez: así la cadena no se bifurca
  const secuencia = await siguiente(tx, empresaId, 'registro')
  if (secuencia === 1) await anotarEvento(tx, empresaId, 'inicio', null)
  const [ultimo] = await tx.select().from(registrosFacturacion).where(eq(registrosFacturacion.empresaId, empresaId)).orderBy(desc(registrosFacturacion.secuencia)).limit(1)
  const alta: DatosAlta = {
    IDEmisorFactura: f.emisor.nif, NumSerieFactura: f.codigo, FechaExpedicionFactura: fechaRegistro(f.fecha), TipoFactura: 'F1',
    // En el registro el total es base más IVA: la retención no forma parte
    CuotaTotal: importeRegistro(f.cuotaIva), ImporteTotal: importeRegistro(f.base + f.cuotaIva), FechaHoraHusoGenRegistro: momentoConHuso(new Date()),
  }
  const anterior = ultimo?.huella ?? ''
  const previo = ultimo?.datos as DatosAlta | undefined
  const datos = {
    IDVersion: '1.0', ...alta, NombreRazonEmisor: f.emisor.razonSocial, FechaOperacion: f.fechaOperacion && fechaRegistro(f.fechaOperacion), DescripcionOperacion: f.descripcion.slice(0, 500),
    Destinatarios: [{ NombreRazon: f.cliente.razonSocial, NIF: f.cliente.nif }],
    Desglose: f.desglose.map((g) => ({ clave: g.iva, TipoImpositivo: g.pct, BaseImponible: importeRegistro(BigInt(g.base)), CuotaRepercutida: importeRegistro(BigInt(g.cuota)) })),
    Encadenamiento: previo ? { RegistroAnterior: { IDEmisorFactura: previo.IDEmisorFactura, NumSerieFactura: previo.NumSerieFactura, FechaExpedicionFactura: previo.FechaExpedicionFactura, Huella: anterior } } : { PrimerRegistro: 'S' },
    SistemaInformatico: SISTEMA, TipoHuella: '01',
  }
  await tx.insert(registrosFacturacion).values({ empresaId, secuencia, tipo: 'alta', documentoId: f.id, datos, huellaAnterior: anterior, huella: huellaAlta(alta, anterior) })
}

/** Recalcula toda la cadena de una empresa. Devuelve el primer registro que no coincide. */
async function revisar(tx: Tx, empresaId: string) {
  let anterior = '', esperado = 1
  for (;;) {
    const tramo = await tx.select().from(registrosFacturacion).where(and(eq(registrosFacturacion.empresaId, empresaId), gt(registrosFacturacion.secuencia, esperado - 1))).orderBy(asc(registrosFacturacion.secuencia)).limit(1000)
    for (const r of tramo) {
      const d = r.datos as DatosAlta
      if (r.secuencia !== esperado || r.huellaAnterior !== anterior || r.huella !== huellaAlta(d, anterior)) return { bien: false, registros: esperado - 1, factura: d.NumSerieFactura }
      anterior = r.huella
      esperado++
    }
    if (tramo.length < 1000) return { bien: true, registros: esperado - 1, factura: null }
  }
}

export const comprobarCadena = (c: Contexto) => conPermiso(c, 'ajustes', 'cambiar', async (tx) => {
  const r = await revisar(tx, c.empresaId)
  await anotarEvento(tx, c.empresaId, r.bien ? 'cadena_correcta' : 'cadena_rota', r.factura)
  return r
})

export const estadoCadena = (c: Contexto) => conPermiso(c, 'ajustes', 'ver', async (tx) => {
  const [n] = await tx.select({ n: count() }).from(registrosFacturacion).where(eq(registrosFacturacion.empresaId, c.empresaId))
  const eventos = await tx.select().from(eventosFacturacion).where(eq(eventosFacturacion.empresaId, c.empresaId)).orderBy(desc(eventosFacturacion.secuencia)).limit(5)
  return { registros: n!.n, eventos }
})
