'use client'
import { CalendarCheck, ListChecks, Lock, Undo2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { AsientoPrevio } from '@/componentes/asiento-previo'
import { Confirmar } from '@/componentes/confirmar'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario } from '@/componentes/formulario'
import { Boton, Campo, cx } from '@/componentes/ui'
import { useValores } from '@/componentes/valores'
import type { PropuestaVista } from '@/modulos/contabilidad/cierre'
import { apuntesExistencias, apuntesImpuesto, calcularImpuesto, tiposIs, type Saldos } from '@/modulos/contabilidad/cierre-calculo'
import { REGIMENES_IS, type RegimenIs } from '@/modulos/contabilidad/tipos'
import { aCentimos, aEuros, euros, leerNumero, paraEditar, sumar } from '@/modulos/dinero/calculo'
import { t } from '@/textos'
import { amortizacion, bloquear, cerrar, deshacer, deudas, existencias, impuesto, iva, quitar, quitarIva, titular } from './acciones'

type Suyo = { empresaId: string; anio: number }
const caja = 'max-h-[55vh] overflow-y-auto flex flex-col gap-3 mb-5'

export function HacerIva({ empresaId, anio, n, aFavor, propuesta, sinCompensar }: Suyo & { n: number; aFavor: bigint; propuesta: PropuestaVista; sinCompensar: PropuestaVista | null }) {
  const [compensa, setCompensa] = useState(true), p = compensa || !sinCompensar ? propuesta : sinCompensar, usa = sinCompensar && sumar(propuesta.apuntes.filter((a) => a.haber).map((a) => a.haber)) > 0n && propuesta.apuntes.some((a) => a.haber && a.cuenta.startsWith('4700'))
  return (
    <Confirmar tranquilo boton={t('cierre.crearAsiento')} titulo={t('cierre.crearIva', { n })} texto={t('cierre.seHara')} confirmar={t('cierre.crearAsiento')} accion={() => iva(empresaId, anio, n, compensa)} disparador={<Boton aria-label={t('cierre.crearIva', { n })}>{t('cierre.verAsiento')}</Boton>}>
      <div className={caja}>
        {usa && <fieldset className="flex flex-col gap-1">{([[true, t('cierre.compensar', { importe: euros(aFavor) })], [false, t('cierre.compensarNo')]] as const).map(([v, texto]) => <label key={texto} className="flex min-h-9 items-center gap-2.5"><input type="radio" name="compensar" checked={compensa === v} onChange={() => setCompensa(v)} className="size-4 accent-principal" />{texto}</label>)}</fieldset>}
        <AsientoPrevio {...p} />
      </div>
    </Confirmar>
  )
}
const Quitar = ({ etiqueta, nombre, accion }: { etiqueta: string; nombre: string; accion: () => ReturnType<typeof quitar> }) => <Confirmar tranquilo boton={t('cierre.deshacerPaso')} titulo={t('cierre.deshacerPasoTitulo', { nombre })} texto={t('cierre.deshacerPasoTexto')} confirmar={t('cierre.deshacerPaso')} accion={accion} disparador={<Boton aria-label={etiqueta}><Undo2 size={16} aria-hidden />{t('cierre.deshacerPaso')}</Boton>} />
export const QuitarIva = ({ empresaId, anio, n }: Suyo & { n: number }) => <Quitar etiqueta={t('cierre.deshacerIva', { n })} nombre={t('cierre.conceptoIva', { n, anio })} accion={() => quitarIva(empresaId, anio, n)} />
export const QuitarPaso = ({ empresaId, anio, paso }: Suyo & { paso: 'existencias' | 'impuesto' | 'titular' }) => <Quitar etiqueta={`${t('cierre.deshacerPaso')}: ${t(`cierre.p_${paso}`)}`} nombre={t(`cierre.p_${paso}`)} accion={() => quitar(empresaId, anio, paso)} />

/** Un paso que solo hay que confirmar: la amortización, las deudas o la cuenta del titular. */
export function HacerPaso({ empresaId, anio, paso, asientos }: Suyo & { paso: 'amortizacion' | 'deudas' | 'titular'; asientos: PropuestaVista[] }) {
  const boton = t(paso === 'amortizacion' ? 'cierre.amortizarTodo' : paso === 'deudas' ? 'cierre.deudasHacer' : 'cierre.titularHacer')
  return <Confirmar tranquilo boton={boton} titulo={boton} texto={t('cierre.seHara')} confirmar={t('cierre.crearAsiento')} accion={() => ({ amortizacion, deudas, titular })[paso](empresaId, anio)} disparador={<Boton tono="principal"><ListChecks size={16} aria-hidden />{boton}</Boton>}><div className={caja}>{asientos.map((p, i) => <AsientoPrevio key={i} {...p} />)}</div></Confirmar>
}

const cifra = (v: string | undefined) => { const n = leerNumero(v?.trim() || '0'); return n && n.decimalPlaces() <= 2 && n.abs().lt(1e12) ? aCentimos(n) : 0n }

export function Existencias({ empresaId, anio, filas, otras, nombres }: Suyo & { filas: { cuenta: string; nombre: string; saldo: bigint }[]; otras: { cuenta: string; nombre: string }[]; nombres: Record<string, string> }) {
  const [extra, setExtra] = useState<typeof filas>([]), todas = [...filas, ...extra], { v, alCambiar } = useValores(Object.fromEntries(filas.map((x) => [`v_${x.cuenta}`, paraEditar(aEuros(x.saldo), 2)])))
  const apuntes = apuntesExistencias(todas.map((x) => ({ ...x, valor: cifra(v[`v_${x.cuenta}`]) }))).map((a) => ({ ...a, nombre: nombres[a.cuenta] })), quedan = otras.filter((x) => !extra.some((y) => y.cuenta === x.cuenta))
  return (
    <div onChange={alCambiar}>
      <Formulario accion={existencias.bind(null, empresaId, anio)} boton={t('cierre.crearAsiento')}>{(r) => <>
        <div className="grid gap-4 sm:grid-cols-2">{todas.map((x) => <Campo key={x.cuenta} nombre={`v_${x.cuenta}`} etiqueta={t('cierre.existenciasCuenta', { nombre: x.nombre })} ayuda={t('cierre.existenciasAhora', { importe: euros(x.saldo) })} inputMode="decimal" autoComplete="off" defaultValue={v[`v_${x.cuenta}`] ?? ''} error={r.errores?.[`v_${x.cuenta}`]} />)}
          {quedan.length > 0 && <Campo key={extra.length} nombre="otra" etiqueta={t('cierre.existenciasOtra')} defaultValue="" onChange={(e) => { const x = otras.find((y) => y.cuenta === e.target.value); if (x) setExtra([...extra, { ...x, saldo: 0n }]) }}><option value="">{t('cierre.existenciasElegir')}</option>{quedan.map((x) => <option key={x.cuenta} value={x.cuenta}>{x.nombre}</option>)}</Campo>}</div>
        {apuntes.length > 0 ? <AsientoPrevio fecha={`${anio}-12-31`} concepto={t('cierre.conceptoExistencias', { anio })} apuntes={apuntes} /> : <p className="text-suave">{t('cierre.existenciasOpcion')}</p>}
      </>}</Formulario>
    </div>
  )
}

export function Impuesto({ empresaId, anio, antes, adelantado, cuentas, ventas, regimen, nombres }: Suyo & { antes: bigint; adelantado: Saldos; cuentas: { gasto: string; pagar: string; devolver: string }; ventas: bigint; regimen: RegimenIs; nombres: Record<string, string> }) {
  const { v, alCambiar } = useValores({ ajustes: '', bases: '', regimen, pct: '', deducciones: '' }), elegido = v.regimen as RegimenIs
  const pagado = sumar(adelantado.map((x) => x.saldo)), r = calcularImpuesto(antes, pagado, { ajustes: cifra(v.ajustes), bases: cifra(v.bases), deducciones: cifra(v.deducciones), regimen: elegido, pct: leerNumero(v.pct ?? '')?.toString() ?? null }, anio), cuota = BigInt(r.cuota), falta = cuota - pagado
  const nombre = (x: RegimenIs) => { const p = tiposIs(x, anio), base = t(`cierre.is_${x}`); return !p || x === 'otro' ? base : p[0] === p[1] ? t('cierre.conTipo', { nombre: base, pct: p[0] }) : t('cierre.conTramos', { nombre: base, a: p[0], b: p[1] }) }
  const apuntes = apuntesImpuesto(cuota, adelantado, cuentas).map((a) => ({ ...a, nombre: nombres[a.cuenta] })), campo = (k: string) => ({ nombre: k, inputMode: 'decimal' as const, autoComplete: 'off', defaultValue: v[k] })
  const linea = (k: string, x: bigint, fuerte = false) => <div className={cx('flex justify-between gap-4 py-1.5', fuerte && 'font-semibold')}><dt>{k}</dt><dd className="whitespace-nowrap tabular-nums">{euros(x)}</dd></div>
  return (
    <div onChange={alCambiar}>
      <Formulario accion={impuesto.bind(null, empresaId, anio)} boton={t('cierre.impuestoGuardar')}>{(s) => <>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo {...campo('ajustes')} etiqueta={t('cierre.impuestoAjustes')} ayuda={t('cierre.impuestoAjustesAyuda')} opcional error={s.errores?.ajustes} />
          <Campo {...campo('bases')} etiqueta={t('cierre.impuestoBases')} ayuda={t('cierre.impuestoBasesAyuda')} opcional error={s.errores?.bases} />
          <Campo nombre="regimen" className={elegido === 'otro' ? '' : 'sm:col-span-2'} etiqueta={t('cierre.impuestoRegimen')} ayuda={t('cierre.impuestoPorque', { importe: euros(ventas) })} defaultValue={elegido} error={s.errores?.regimen}>{REGIMENES_IS.filter((x) => x === 'otro' || tiposIs(x, anio)).map((x) => <option key={x} value={x}>{nombre(x)}</option>)}</Campo>
          {elegido === 'otro' && <Campo {...campo('pct')} etiqueta={t('cierre.impuestoPct')} error={s.errores?.pct} />}
          <Campo {...campo('deducciones')} etiqueta={t('cierre.impuestoDeducciones')} ayuda={t('cierre.impuestoDeduccionesAyuda')} opcional error={s.errores?.deducciones} />
        </div>
        <dl aria-live="polite" className="rounded-xl bg-fondo px-4 py-2">{linea(t('cierre.impuestoAntes'), antes)}{linea(t('cierre.impuestoBase'), BigInt(r.base))}{linea(t('cierre.impuestoCuota'), cuota, true)}{pagado ? linea(t('cierre.impuestoPagado'), -pagado) : null}{pagado ? linea(t(falta < 0n ? 'cierre.impuestoSobra' : 'cierre.impuestoFalta'), falta < 0n ? -falta : falta, true) : null}</dl>
        {apuntes.length > 0 ? <AsientoPrevio fecha={`${anio}-12-31`} concepto={t('cierre.conceptoImpuesto', { anio })} apuntes={apuntes} /> : <p className="text-suave">{t('cierre.impuestoNada')}</p>}
      </>}</Formulario>
    </div>
  )
}

export const Cerrar = ({ empresaId, anio, faltan }: Suyo & { /** Avisa, pero no impide cerrar. */ faltan: string[] }) => (
  <Confirmar tranquilo boton={t('cierre.cerrar', { anio, siguiente: anio + 1 })} titulo={t('cierre.cerrarTitulo', { anio })} texto={t('cierre.cerrarTexto', { anio })} confirmar={faltan.length ? t('cierre.cerrarIgual') : t('cierre.cerrar', { anio, siguiente: anio + 1 })} accion={() => cerrar(empresaId, anio)} disparador={<Boton tono="principal"><CalendarCheck size={16} aria-hidden />{t('cierre.cerrar', { anio, siguiente: anio + 1 })}</Boton>}>
    {faltan.length > 0 && <div className="mb-4 rounded-xl bg-aviso-fondo px-4 py-3"><p className="font-semibold text-aviso">{t('cierre.quedan')}</p><ul className="mt-1 list-disc pl-5">{faltan.map((x) => <li key={x}>{x}</li>)}</ul></div>}
  </Confirmar>
)
export const Deshacer = ({ empresaId, anio }: Suyo) => <Confirmar boton={t('cierre.deshacer')} titulo={t('cierre.deshacerTitulo', { anio })} texto={t('cierre.deshacerTexto', { anio })} confirmar={t('cierre.deshacer')} accion={() => deshacer(empresaId, anio)} disparador={<Boton><Undo2 size={16} aria-hidden />{t('cierre.deshacer')}</Boton>} />
export const Bloquear = ({ empresaId, anio }: Suyo) => <Confirmar tranquilo boton={t('cierre.bloquear')} titulo={t('cierre.bloquearTitulo', { anio })} texto={t('cierre.bloquearTexto')} confirmar={t('cierre.bloquear')} accion={() => bloquear(empresaId, anio)} disparador={<Boton><Lock size={16} aria-hidden />{t('cierre.bloquear')}</Boton>} />
export function VerAsientos({ titulo, children }: { titulo: string; children: ReactNode }) {
  return <Dialogo titulo={titulo} disparador={<Boton aria-label={`${t('cierre.verAsiento')}: ${titulo}`}>{t('cierre.verAsiento')}</Boton>}><div className="flex flex-col gap-3">{children}</div></Dialogo>
}
