'use server'
import { z } from 'zod'
import type { Accion } from '@/componentes/formulario'
import { guardarMemoria, guardarReparto } from '@/modulos/contabilidad/cuentas-anuales'
import { esquemaReparto } from '@/modulos/contabilidad/esquema'
import { rellenar } from '../hacer'

type P = Parameters<Accion>
const anio = z.number().int().min(2000).max(2100), textos = z.record(z.string(), z.unknown()).transform((d) => Object.fromEntries(Object.entries(d).filter((x): x is [string, string] => typeof x[1] === 'string')))

export const memoria = async (empresaId: string, cual: number, ...[, datos]: P) => rellenar(empresaId, textos, datos, (c, v) => guardarMemoria(c, anio.parse(cual), v))
export const reparto = async (empresaId: string, cual: number, ...[, datos]: P) => rellenar(empresaId, esquemaReparto, datos, (c, v) => guardarReparto(c, anio.parse(cual), v))
