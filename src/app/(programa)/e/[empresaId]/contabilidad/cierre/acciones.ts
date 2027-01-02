'use server'
import type { Accion } from '@/componentes/formulario'
import { amortizarAnio, apuntarTitular, cerrarAnio, deshacerCierre, deshacerIva, deshacerPaso, guardarExistencias, guardarImpuesto, liquidarIva, reclasificarAnio } from '@/modulos/contabilidad/cierre'
import { esquemaExistencias, esquemaImpuesto } from '@/modulos/contabilidad/esquema'
import { bloquearAnio } from '@/modulos/contabilidad/meses'
import { NoSePuede } from '@/modulos/permisos/calculo'
import { t } from '@/textos'
import { hacer, rellenar, seguir } from '../hacer'

type R = ReturnType<Accion>
type P = Parameters<Accion>
/** Lo que llega del navegador puede ser cualquier cosa. */
const anioDe = (x: unknown) => { const n = Number(x); if (!Number.isInteger(n) || n < 2000 || n > 2100) throw new NoSePuede(t('errores.fecha')); return n }
const trimestre = (x: unknown) => { const n = Number(x); if (![1, 2, 3, 4].includes(n)) throw new NoSePuede(t('errores.fecha')); return n }

export async function iva(empresaId: string, anio: number, n: number, compensar: boolean) { const c = await seguir(empresaId); return hacer(async () => liquidarIva(c, anioDe(anio), trimestre(n), compensar === true)) }
export async function quitarIva(empresaId: string, anio: number, n: number) { const c = await seguir(empresaId); return hacer(async () => deshacerIva(c, anioDe(anio), trimestre(n))) }
export async function amortizacion(empresaId: string, anio: number) { const c = await seguir(empresaId); return hacer(async () => amortizarAnio(c, anioDe(anio))) }
export async function deudas(empresaId: string, anio: number) { const c = await seguir(empresaId); return hacer(async () => reclasificarAnio(c, anioDe(anio))) }
export async function titular(empresaId: string, anio: number) { const c = await seguir(empresaId); return hacer(async () => apuntarTitular(c, anioDe(anio))) }
export async function quitar(empresaId: string, anio: number, paso: string) {
  const c = await seguir(empresaId)
  return hacer(async () => { if (paso !== 'existencias' && paso !== 'impuesto' && paso !== 'titular') throw new NoSePuede(t('comun.errorInesperado')); return deshacerPaso(c, anioDe(anio), paso) })
}
export async function cerrar(empresaId: string, anio: number) { const c = await seguir(empresaId); return hacer(async () => cerrarAnio(c, anioDe(anio))) }
export async function deshacer(empresaId: string, anio: number) { const c = await seguir(empresaId); return hacer(async () => deshacerCierre(c, anioDe(anio))) }
export async function bloquear(empresaId: string, anio: number) { const c = await seguir(empresaId); return hacer(async () => bloquearAnio(c, anioDe(anio))) }

export const existencias = async (empresaId: string, anio: number, ...[, datos]: P): R => rellenar(empresaId, esquemaExistencias, datos, async (c, v) => guardarExistencias(c, anioDe(anio), v))
export const impuesto = async (empresaId: string, anio: number, ...[, datos]: P): R => rellenar(empresaId, esquemaImpuesto, datos, async (c, v) => guardarImpuesto(c, anioDe(anio), v))
