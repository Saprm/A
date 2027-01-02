import { ChevronDown, History } from 'lucide-react'
import Link from '@/componentes/enlace'
import { PildorasEtiquetas } from '@/componentes/etiquetas'
import { TIPOS_ACTIVO, type TipoActivo } from '@/modulos/activos/tipos'
import type { Reparto } from '@/modulos/etiquetas/tipos'
import { CLASES_PRESTAMO, type ClasePrestamo } from '@/modulos/prestamos/tipos'
import { Titulo } from '@/componentes/pagina'
import { estiloBoton, Panel, Pildora } from '@/componentes/ui'
import { euros } from '@/modulos/dinero/calculo'
import { esFecha, fecha as fechaDia } from '@/modulos/dinero/fechas'
import { ROLES, TIPOS_EMPRESA, type Rol, type TipoEmpresa } from '@/modulos/empresas/tipos'
import { listarHistorial } from '@/modulos/historial/servicio'
import type { TipoDescuento } from '@/modulos/ventas/tipos'
import { exigirAjustes } from '@/modulos/sesion/servicio'
import { fechaHora, nombreMes, t, type ClaveTexto } from '@/textos'

export const metadata = { title: t('ajustes.historial') }

/** Identificadores internos: están guardados, pero a la persona no le dicen nada. */
const OCULTOS = ['id', 'empresa_id', 'usuario_id', 'contacto_id', 'serie_id', 'documento_id', 'producto_id', 'asiento_id', 'asiento_anulacion_id', 'compra_id', 'creado_por', 'empleado_id', 'recurrente_id', 'modelo_id', 'reembolso_id', 'anula_id', 'tarjeta_id', 'cerrado_por', 'reabierto_por', 'activo_id', 'prestamo_id', 'grupo_id', 'baja_factura_id', 'baja_asiento_id']
const IMPORTES = ['base', 'cuota_iva', 'cuota_retencion', 'total', 'importe', 'no_deducible', 'cuota', 'exceso', 'debe', 'haber', 'valor', 'residual', 'previo', 'baja_precio', 'capital', 'interes']

function valor(campo: string, v: unknown) {
  if (v === null || v === undefined || v === '') return <em className="text-suave">{t('historial.vacioValor')}</em>
  if (campo === 'rol' && ROLES.includes(v as Rol)) return t(`roles.${v as Rol}`)
  if (campo === 'tipo' && TIPOS_EMPRESA.includes(v as TipoEmpresa)) return t(`tipos.${v as TipoEmpresa}`)
  if (campo === 'tipo' && TIPOS_ACTIVO.includes(v as TipoActivo)) return t(`tiposActivo.${v as TipoActivo}`)
  if (campo === 'clase' && CLASES_PRESTAMO.includes(v as ClasePrestamo)) return t(`clasesPrestamo.${v as ClasePrestamo}`)
  if (campo === 'baja_motivo') return t(v === 'venta' ? 'activos.vendido' : 'activos.deBaja')
  if (campo === 'reparto') return (v as Reparto).length ? <PildorasEtiquetas reparto={v as Reparto} /> : <em className="text-suave">{t('historial.vacioValor')}</em>
  if (campo === 'tipo_descuento') return t(`descuentos.${v as TipoDescuento}`)
  if (campo === 'mes') return nombreMes(String(v))
  if (typeof v === 'boolean') return t(v ? 'comun.si' : 'comun.no')
  if (typeof v === 'string' && esFecha(v)) return fechaDia(String(v))
  if (IMPORTES.includes(campo)) return euros(BigInt(v as number))
  if (Array.isArray(v) && v.every((x) => typeof x === 'string')) return v.join(', ')
  // Copias fijas, imágenes y otros datos largos: basta saber que han cambiado
  if (typeof v === 'object' || String(v).startsWith('data:')) return t('historial.guardado')
  if (campo.endsWith('_en')) return fechaHora(new Date(String(v)))
  return String(v)
}

export default async function Historial({ params, searchParams }: { params: Promise<{ empresaId: string }>; searchParams: Promise<{ antes?: string }> }) {
  const { empresaId } = await params
  const { contexto } = await exigirAjustes(empresaId)
  const antes = Number((await searchParams).antes)
  const desde = Number.isSafeInteger(antes) && antes > 0 ? antes : undefined
  const { filas, hayMas } = await listarHistorial(contexto, desde)
  return (
    <>
      <Titulo titulo={t('ajustes.historial')} texto={t('historial.texto')} ayuda={t('historial.ayuda')} />
      <Panel>
        {!filas.length && <div className="flex flex-col items-start gap-2"><History size={26} className="text-principal" aria-hidden /><h2 className="text-lg font-semibold">{t('historial.vacio')}</h2><p className="text-suave">{t('historial.vacioTexto')}</p></div>}
        <ul className="divide-y divide-linea">
          {filas.map((f) => {
            const cambios = Object.entries(f.cambios).filter(([k]) => !OCULTOS.includes(k))
            return (
              <li key={f.id}>
                <details className="group">
                  <summary className="flex list-none flex-wrap items-center gap-x-4 gap-y-1 rounded-xl py-3.5">
                    <ChevronDown size={16} className="shrink-0 text-suave transition-transform duration-200 group-open:rotate-180" aria-hidden />
                    <span className="min-w-0 flex-1 basis-60"><strong className="font-semibold">{f.usuarioNombre ?? t('historial.sistema')}</strong> {t(`frases.${f.entidad}_${f.accion}` as ClaveTexto)} {f.entidad !== 'bloqueos' && esFecha(f.descripcion ?? '') ? fechaDia(f.descripcion!) : f.entidad === 'bloqueos' && esFecha(f.descripcion ?? '') ? nombreMes(f.descripcion!) : f.descripcion}</span>
                    <Pildora tono="neutro">{t(`origenes.${f.origen}`)}</Pildora>
                    <time dateTime={f.fecha.toISOString()} className="text-suave tabular-nums">{fechaHora(f.fecha)}</time>
                  </summary>
                  <div className="overflow-x-auto pb-4 sm:pl-8">
                    <table className="w-full text-left">
                      <thead className="text-sm text-suave"><tr>{[t('historial.campo'), t('historial.antes'), t('historial.despues')].map((x) => <th key={x} scope="col" className="border-b border-linea py-2 pr-4 font-medium">{x}</th>)}</tr></thead>
                      <tbody>{cambios.map(([k, c]) => (
                        <tr key={k} className="align-top"><th scope="row" className="py-2 pr-4 font-medium">{t(`campos.${k}` as ClaveTexto)}</th><td className="py-2 pr-4 break-words">{valor(k, c.antes)}</td><td className="py-2 break-words">{valor(k, c.despues)}</td></tr>
                      ))}</tbody>
                    </table>
                  </div>
                </details>
              </li>
            )
          })}
        </ul>
      </Panel>
      {(desde || hayMas) && (
        <div className="flex flex-wrap gap-3">
          {desde && <Link href="?" className={estiloBoton()}>{t('historial.recientes')}</Link>}
          {hayMas && <Link href={`?antes=${filas.at(-1)!.id}`} className={estiloBoton()}>{t('historial.anteriores')}</Link>}
        </div>
      )}
    </>
  )
}
