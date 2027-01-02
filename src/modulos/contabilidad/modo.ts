import { eq } from 'drizzle-orm'
import type { Contexto, Tx } from '@/db/conexion'
import { empresas } from '@/db/esquema'
import { sumar } from '@/modulos/dinero/calculo'
import { hoy } from '@/modulos/dinero/fechas'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { conPermiso } from '@/modulos/permisos/servicio'
import { t } from '@/textos'
import { abrir } from './apertura'
import { RAIZ, subcuenta } from './calculo'
import { saldar } from './cierre-calculo'
import type { DatosAsiento } from './esquema'
import { saldosEn } from './informes'
import { asegurarCuentas, crearAsiento, nombresDeCuentas } from './servicio'

/** El paso vale desde el 1 de enero del año en curso: el modo no cambia a mitad de un ejercicio. */
export const inicioCompleta = () => `${hoy().slice(0, 4)}-01-01`
const antes = (dia: string) => `${Number(dia.slice(0, 4)) - 1}-12-31`

const saldosDe = async (tx: Tx, empresaId: string) => (await saldosEn(tx, empresaId, antes(inicioCompleta()))).map((x) => ({ codigo: x.codigo, nombre: x.nombre, saldo: x.saldo + x.previo })).filter((x) => x.saldo)

/** Los saldos iniciales que salen de lo apuntado hasta ahora. Lo que ha ganado y lo que ha metido o sacado es su capital. */
export const saldosParaCompleta = (c: Contexto) => conPermiso(c, 'contabilidad', 'ver', async (tx) => {
  const [e] = await tx.select().from(empresas).where(eq(empresas.id, c.empresaId)), lista = await saldosDe(tx, c.empresaId), capital = subcuenta(RAIZ.capitalTitular, e!.longitudCuenta)
  const suyo = (x: { codigo: string }) => /^([67]|129|550|102)/.test(x.codigo), resto = sumar(lista.filter(suyo).map((x) => x.saldo))
  // El IVA de otros años va junto: si no, contaría otra vez en el primer trimestre
  const deIva = (x: { codigo: string }) => /^(47[27]|4700|4750)/.test(x.codigo), iva = sumar(lista.filter(deIva).map((x) => x.saldo))
  return [...lista.filter((x) => !suyo(x) && !deIva(x)), ...(iva ? [{ codigo: subcuenta(iva > 0n ? RAIZ.ivaFavor : RAIZ.ivaPagar, e!.longitudCuenta), nombre: '', saldo: iva }] : []), ...(resto ? [{ codigo: capital, nombre: '', saldo: resto }] : [])].sort((a, b) => a.codigo.localeCompare(b.codigo))
})

/** De la simplificada a la completa. Lo de antes queda a cero el 31 de diciembre y el año empieza con los saldos que da la persona: todo a la vez o nada. */
export const pasarACompleta = (c: Contexto, d: DatosAsiento, nombres: Record<string, string>) => conPermiso(c, 'contabilidad', 'cambiar', async (tx) => {
  const [e] = await tx.select().from(empresas).where(eq(empresas.id, c.empresaId)).for('update'), desde = inicioCompleta()
  if (e!.modo !== 'simplificada') throw new NoSePuede(t('modo.yaCompleta'))
  if (d.fecha !== desde) throw new NoSePuede(t('modo.fecha', { fecha: desde.split('-').reverse().join('/') }), 'fecha')
  const viejos = saldar(await saldosDe(tx, c.empresaId))
  if (viejos.length) {
    await asegurarCuentas(tx, e!, await nombresDeCuentas(tx, e!, viejos.map((a) => a.cuenta)))
    await crearAsiento(tx, c.empresaId, { fecha: antes(desde), tipo: 'cambio_modo', concepto: t('modo.concepto', { fecha: desde.split('-').reverse().join('/') }), apuntes: viejos })
  }
  await tx.update(empresas).set({ modo: 'completa', completaDesde: desde, actualizadoEn: new Date() }).where(eq(empresas.id, c.empresaId))
  return abrir(tx, c, d, nombres)
})

/** De la completa a la simplificada. No se borra nada: los libros salen de lo mismo. */
export const pasarASimplificada = (c: Contexto) => conPermiso(c, 'ajustes', 'cambiar', async (tx) => {
  const [e] = await tx.select().from(empresas).where(eq(empresas.id, c.empresaId)).for('update')
  if (e!.tipo !== 'autonomo') throw new NoSePuede(t('modo.soloAutonomo'))
  await tx.update(empresas).set({ modo: 'simplificada', completaDesde: null, actualizadoEn: new Date() }).where(eq(empresas.id, c.empresaId))
})
