'use client'
import { Check, CircleAlert, CircleCheck, Plus, Trash2, TriangleAlert, UserRoundPlus } from 'lucide-react'
import Link from '@/componentes/enlace'
import { useCallback, useMemo, useRef, useState, useTransition, type ComponentProps, type ReactNode } from 'react'
import { Autocompletar } from '@/componentes/autocompletar'
import { useBorrador } from '@/componentes/borrador'
import { CamposContacto } from '@/componentes/campos-contacto'
import { Confirmar } from '@/componentes/confirmar'
import { Dialogo } from '@/componentes/dialogo'
import { ElegirEtiquetas, PildorasEtiquetas } from '@/componentes/etiquetas'
import { Formulario } from '@/componentes/formulario'
import { Girando } from '@/componentes/movimiento'
import { Nuevo } from '@/componentes/nuevo'
import { Aviso, Boton, cx, estiloEntrada, Panel } from '@/componentes/ui'
import { cuotaDe, cuotaRara, desdeTotal, resumir } from '@/modulos/compras/calculo'
import type { EntradaGasto } from '@/modulos/compras/esquema'
import { CLASES_PAPEL, DEDUCIBLES, MEDIOS_PAGO, REGIMENES, type Regimen } from '@/modulos/compras/tipos'
import { aCentimos, aEuros, euros, leerNumero, numero, paraEditar, repartir } from '@/modulos/dinero/calculo'
import { sumarDias } from '@/modulos/dinero/fechas'
import type { Duda, ProveedorLeido } from '@/modulos/escaner/tipos'
import type { Reparto } from '@/modulos/etiquetas/tipos'
import { esNifPersona } from '@/modulos/nif/calculo'
import { t } from '@/textos'
import { confirmar, guardar, nuevoProveedor, papelera, proveedor, type GastoGuardado } from './acciones'
import { ElegirPersona, type Personas } from './persona'
import { RepartirPorcentaje } from './repartir'

type Impuesto = { clave: string; clase: 'iva' | 'retencion'; nombre: string; porcentaje: string; desde: string; hasta: string | null }
type LineaGuardada = EntradaGasto['lineas'][number] & { nombreCuenta: string; reparto: Reparto }
export type EstadoEditor = Omit<EntradaGasto, 'lineas'> & { lineas: LineaGuardada[] }
type Linea = LineaGuardada & { k: number; /** Escrita a mano: ya no se recalcula sola. */ cuotaPropia: boolean; /** La base ha salido del total. */ baseSola: boolean }
type Estado = Omit<EstadoEditor, 'lineas'> & { lineas: Linea[]; venceSolo: boolean; retencionPropia: boolean; dias: number }
type Props = {
  empresaId: string; id: string | null; inicial: EstadoEditor; primera: GastoGuardado; nombreProveedor: string; impuestos: Impuesto[]; personas: Personas; /** Lo ha preparado el programa porque se repite. */ repetido?: boolean; alCrear?: (direccion: string) => void
  /** Foto o PDF del gasto, que se ve al lado. */ documento?: ReactNode; /** Lo que no se ha visto claro al leerlo. */ lectura?: { leida: boolean; dudas: Duda[]; proveedor: ProveedorLeido | null }
}

let clave = 0
const etiqueta = 'mb-1.5 block font-medium', pequena = 'mb-1 block text-sm text-suave'
const Error_ = ({ children }: { children?: string }) => (children ? <p className="mt-1 text-sm font-medium text-error">{children}</p> : null)
const leer = (v: string) => { const n = leerNumero(v); return n && n.decimalPlaces() <= 2 ? aCentimos(n) : 0n }
const escribir = (c: bigint) => paraEditar(aEuros(c), 2)
const vacia = (x: Partial<Linea> = {}): Linea => ({ k: ++clave, concepto: '', cuenta: '', nombreCuenta: '', base: '', iva: 'iva21', cuota: '', deduciblePct: '100', reparto: [], cuotaPropia: false, baseSola: true, ...x })

/** Todo lo que se calcula solo: lo que la persona ha escrito a mano no se toca. */
function recalcular(d: Estado, pct: (clave: string | null) => string): Estado {
  let { cuotaRetencion } = d, lineas = d.lineas
  const [unica] = lineas
  if (lineas.length === 1 && unica!.baseSola && d.total.trim()) {
    const r = desdeTotal(leer(d.total), { ivaPct: pct(unica!.iva), retencionPct: pct(d.retencion), regimen: d.regimen })
    lineas = [{ ...unica!, base: escribir(r.base), cuota: escribir(r.cuota), cuotaPropia: false }]
    if (!d.retencionPropia) cuotaRetencion = d.retencion ? escribir(r.cuotaRetencion) : ''
  } else {
    lineas = lineas.map((l) => (l.cuotaPropia && d.regimen === 'nacional' && Number(pct(l.iva)) ? l : { ...l, cuotaPropia: false, cuota: l.base.trim() ? escribir(cuotaDe(leer(l.base), pct(l.iva))) : '' }))
    if (!d.retencionPropia) cuotaRetencion = d.retencion ? escribir(cuotaDe(lineas.reduce((s, l) => s + leer(l.base), 0n), pct(d.retencion))) : ''
  }
  return { ...d, lineas, cuotaRetencion, vence: d.clase === 'tique' ? null : d.venceSolo ? sumarDias(d.fecha, d.dias) : d.vence }
}

export function Editor({ empresaId, id: idInicial, inicial, primera, nombreProveedor, impuestos, personas, repetido, alCrear, documento, lectura }: Props) {
  const ruta = `/e/${empresaId}/compras/gastos`
  const [inicio] = useState<Estado>(() => ({
    ...inicial, dias: 0, venceSolo: !idInicial, retencionPropia: !!idInicial && !!inicial.retencion,
    lineas: inicial.lineas.length ? inicial.lineas.map((l) => ({ ...l, k: ++clave, cuotaPropia: !!idInicial && !!l.base, baseSola: !l.base })) : [vacia()],
  }))
  const enviarlo = useCallback(async (id: string | null, d: Estado): Promise<GastoGuardado> => {
    // Una línea en blanco es solo un hueco para escribir: no se guarda
    const llenas = d.lineas.map((l, i) => [l, i] as const).filter(([l]) => l.concepto.trim() || l.base.trim() || l.cuenta)
    const { clase, contactoId, numero, fecha, vence, regimen, conDatos, retencion, cuotaRetencion, total, pagadoMedio, empleadoId, tarjetaId, pagadoFecha, noDuplicado, notas } = d
    const g = await guardar(empresaId, id, { clase, contactoId, numero, fecha, vence, regimen, conDatos, retencion, cuotaRetencion, total, pagadoMedio, empleadoId, tarjetaId, pagadoFecha, noDuplicado, notas, lineas: llenas.map(([{ concepto, cuenta, base, iva, cuota, deduciblePct, reparto }]) => ({ concepto, cuenta, base, iva, cuota, deduciblePct, reparto })) })
    return { ...g, errores: Object.fromEntries(Object.entries(g.errores).map(([k, v]) => { const m = k.match(/^lineas\.(\d+)\.(.+)$/); return [m ? `lineas.${llenas[Number(m[1])]?.[1]}.${m[2]}` : k, v] })) }
  }, [empresaId])
  const [conPrimera] = useState(primera)
  const nacer = useCallback((id: string) => { alCrear?.(`${ruta}/${id}`); return `${ruta}/${id}` }, [alCrear, ruta])
  const { d, id, r, estado, cambiar: aplicar, enviar, esperar, soltar } = useBorrador<Estado, GastoGuardado>({ inicial: inicio, id: idInicial, primera: conPrimera, guardar: enviarlo, alCrear: nacer })

  const tipos = useCallback((fecha: string) => impuestos.filter((x) => x.desde <= fecha && (!x.hasta || x.hasta >= fecha)), [impuestos])
  const vigentes = useMemo(() => tipos(d.fecha), [tipos, d.fecha])
  const pct = (c: string | null) => vigentes.find((x) => x.clave === c)?.porcentaje ?? '0'
  const cambiar = useCallback((x: Partial<Estado> | ((a: Estado) => Partial<Estado>)) => aplicar((antes) => {
    const nuevo = { ...antes, ...(typeof x === 'function' ? x(antes) : x) }, suyos = tipos(nuevo.fecha)
    return recalcular(nuevo, (c) => suyos.find((y) => y.clave === c)?.porcentaje ?? '0')
  }), [aplicar, tipos])
  const linea = (k: number, x: Partial<Linea>) => cambiar((a) => ({ lineas: a.lineas.map((l) => (l.k === k ? { ...l, ...x } : l)) }))

  // ─── Lo dudoso de la lectura: deja de estar marcado al cambiarlo o al pasar por él ───
  const [dudas, setDudas] = useState<ReadonlySet<Duda>>(() => new Set(lectura?.dudas))
  const visto = (k: Duda) => setDudas((a) => (a.has(k) ? new Set([...a].filter((x) => x !== k)) : a))
  const dudar = (k: Duda) => ({ hay: dudas.has(k), alVer: () => visto(k) })
  const leido = !d.contactoId && lectura?.proveedor || null, nombreLeido = leido && (leido.nombre || leido.nif || '')

  // ─── Proveedor ───
  const [texto, setTexto] = useState(nombreProveedor), [creando, setCreando] = useState<string | null>(null), eleccion = useRef(0)
  const ponerProveedor = (suyo: string) => {
    const n = ++eleccion.current
    esperar((async () => {
      const k = await proveedor(empresaId, suyo).catch(() => null)
      // Mientras llegaba se ha escrito otro
      if (n !== eleccion.current) return
      setTexto(k?.nombre ?? '')
      if (!k) return
      cambiar((a) => ({
        contactoId: k.id, dias: k.dias, regimen: k.regimen, retencion: a.retencionPropia ? a.retencion : k.retencion,
        // Su cuenta de siempre, solo donde aún no se ha elegido ninguna
        lineas: a.lineas.map((l) => (k.habitual && !l.cuenta ? { ...l, cuenta: k.habitual.cuenta, nombreCuenta: k.habitual.nombreCuenta, deduciblePct: paraEditar(k.habitual.deduciblePct), ...(l.cuotaPropia || (l.base && !l.baseSola) ? {} : { iva: k.habitual.iva }) } : l)),
      }))
    })())
  }

  // ─── Comprobaciones al momento ───
  const ivas = vigentes.filter((x) => x.clase === 'iva'), retenciones = vigentes.filter((x) => x.clase === 'retencion')
  const importes = d.lineas.map((l) => ({ base: leer(l.base), cuota: leer(l.cuota), ivaPct: pct(l.iva), deduciblePct: leerNumero(l.deduciblePct)?.toString() ?? '0' }))
  const suma = resumir(importes, { regimen: d.regimen, cuotaRetencion: d.retencion ? leer(d.cuotaRetencion) : 0n })
  const total = leer(d.total), diferencia = total - suma.total, grande = diferencia < 0n ? -diferencia : diferencia
  const cuadra = !!d.total.trim() && diferencia === 0n && total !== 0n
  const tique = d.clase === 'tique', dudoso = tique && !d.conDatos && suma.deducible !== 0n
  const err = (k: string) => r.errores[k]
  const ajustar = () => cambiar((a) => {
    const i = importes.reduce((m, l, j) => (l.cuota > (importes[m]?.cuota ?? 0n) ? j : m), 0)
    return { lineas: a.lineas.map((l, j) => (j === i ? { ...l, cuota: escribir(leer(l.cuota) + diferencia), cuotaPropia: true, baseSola: false } : l)) }
  })

  // ─── Confirmar ───
  const [confirmando, empezar] = useTransition(), [abierto, setAbierto] = useState(false), [fallo, setFallo] = useState('')
  const hacer = () => empezar(async () => {
    setFallo('')
    const g = await enviar() ?? r
    if (g.mensaje || Object.keys(g.errores).length || g.faltas.length) return setAbierto(true)
    const x = await confirmar(empresaId, g.id!)
    if (x?.mensaje) { setFallo(x.mensaje); setAbierto(true) }
  })
  const comprobando = estado === 'pendiente' || estado === 'guardando'

  const resumen = (
    <div className="flex flex-col gap-4">
      <Panel>
        <dl className="flex flex-col gap-1.5 tabular-nums">
          <Suma k={t('ventas.base')} v={suma.base} />
          {suma.cuotaIva !== 0n && <Suma k={t(d.regimen === 'nacional' ? 'ventas.iva' : 'compras.ivaPropio')} v={suma.cuotaIva} />}
          {d.retencion && <Suma k={t('ventas.retencionDe', { pct: numero(pct(d.retencion)) })} v={-leer(d.cuotaRetencion)} />}
          <Suma k={t('compras.suma')} v={suma.total} fuerte />
        </dl>
        {suma.noDeducible !== 0n && <p className="mt-3 animate-aparecer text-sm text-suave">{t('compras.noDeducibleNota', { importe: euros(suma.noDeducible) })}</p>}
        {!d.total.trim() ? suma.total !== 0n && <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">{t('compras.faltaTotal')}<Boton className="min-h-9 px-3 py-1" onClick={() => cambiar({ total: escribir(suma.total) })}>{t('compras.ponerTotal', { importe: euros(suma.total) })}</Boton></p>
          : cuadra ? <p role="status" className="mt-3 flex animate-aparecer items-center gap-2 font-medium text-correcto"><CircleCheck size={17} aria-hidden />{t('compras.cuadra')}</p>
          : <div role="status" className="mt-3 animate-aparecer rounded-xl bg-aviso-fondo p-3 text-sm"><p className="flex items-start gap-2 font-medium text-aviso"><TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />{t(diferencia > 0n ? 'compras.faltan' : 'compras.sobran', { diferencia: euros(grande), total: euros(total) })}</p>
              {grande <= 5n && suma.cuotaIva !== 0n && d.regimen === 'nacional' && <Boton className="mt-2 min-h-9 px-3 py-1" onClick={ajustar}>{t('compras.ajustar')}</Boton>}</div>}
      </Panel>
      <div className="flex items-baseline justify-between gap-4 rounded-panel bg-principal p-5 text-sobre-principal"><span className="text-lg">{t(total < 0n ? 'compras.aFavor' : 'compras.aPagar')}</span><output aria-live="polite" className="text-2xl font-semibold tracking-tight tabular-nums">{euros(total < 0n ? -total : total)}</output></div>
    </div>
  )

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        <p role="status" className={cx('flex min-h-6 w-full items-center gap-2 text-sm sm:mr-auto sm:w-auto', estado === 'revisar' ? 'font-medium text-error' : 'text-suave')}>
          {estado === 'guardando' && <><Girando size={15} />{t('ventas.guardando')}</>}{estado === 'pendiente' && t('ventas.sinGuardar')}
          {estado === 'guardado' && <><Check size={15} className="animate-brotar text-correcto" aria-hidden />{t('ventas.guardado')}</>}{estado === 'revisar' && <><CircleAlert size={15} aria-hidden />{r.mensaje ?? t('ventas.revisar')}</>}
        </p>
        <Boton tono="principal" disabled={confirmando} onClick={hacer}>{confirmando && <Girando />}{t(confirmando ? 'compras.confirmando' : 'compras.confirmar')}</Boton>
      </div>

      {!comprobando && r.duplicados.length > 0 && <div role="alert" className="animate-aparecer rounded-xl bg-aviso-fondo p-4">
        <p className="flex items-start gap-2 font-semibold text-aviso"><TriangleAlert size={17} className="mt-0.5 shrink-0" aria-hidden />{t(`compras.duplicado_${r.duplicados[0]!.motivo}`)}</p>
        <ul className="mt-1.5 flex flex-col gap-1 pl-6">{r.duplicados.map((x) => <li key={x.id}>{x.ajeno ? x.texto : <Link href={`${ruta}/${x.id}`} className="font-medium text-principal underline">{x.texto}</Link>}</li>)}</ul>
        <label className="mt-2 flex min-h-10 items-center gap-2.5 pl-6"><input type="checkbox" checked={d.noDuplicado} onChange={(e) => cambiar({ noDuplicado: e.target.checked })} className="size-5 accent-principal" />{t('compras.noDuplicado')}</label>
      </div>}

      {repetido && <div role="note" className="rounded-xl bg-tinte px-4 py-3">{t('compras.delPrograma')}</div>}
      {lectura && <div role="note" className={cx('rounded-xl px-4 py-3 font-medium', !lectura.leida || lectura.dudas.length ? 'bg-aviso-fondo text-aviso' : 'bg-correcto-fondo text-correcto')}>{t(!lectura.leida ? 'escaner.noHePodido' : lectura.dudas.length ? 'escaner.compruebaTodo' : 'escaner.compruebaBien')}
        {lectura.dudas.includes('empresa') && <p className="mt-1.5">{t('escaner.otraEmpresa')}</p>}</div>}

      <div className={cx('grid items-start gap-5', documento ? 'lg:grid-cols-2' : 'lg:grid-cols-5')}>
        {documento && <div className="min-w-0 lg:sticky lg:top-5">{documento}</div>}
        <div className={cx('flex min-w-0 flex-col gap-5', !documento && 'lg:col-span-3')}>
          <Panel className="grid gap-4 sm:grid-cols-6">
            <fieldset className="sm:col-span-6"><legend className="sr-only">{t('compras.clase')}</legend>
              <div className="inline-flex gap-1 rounded-full bg-fondo p-1">{CLASES_PAPEL.map((x) => (
                <label key={x} className="flex min-h-9 cursor-pointer items-center rounded-full px-4 font-medium text-suave pulsable has-checked:bg-panel has-checked:font-semibold has-checked:text-principal has-checked:shadow-sm has-focus-visible:outline-3 has-focus-visible:outline-principal">
                  {/* Un tique casi siempre está ya pagado y no lleva los datos de la empresa */}
                  <input type="radio" name="clase" value={x} checked={d.clase === x} className="sr-only" onChange={() => cambiar(x === 'tique' ? { clase: x, conDatos: false, ...(id ? {} : { pagadoMedio: 'banco' }) } : { clase: x, conDatos: true, ...(id ? {} : { pagadoMedio: null, empleadoId: null, pagadoFecha: null }) })} />{t(`clasesCompra.${x}`)}
                </label>
              ))}</div></fieldset>
 <Duda_ {...dudar('proveedor')} className="sm:col-span-6"><label htmlFor="proveedor" className={etiqueta}>{t(tique ? 'compras.proveedorTique' : 'compras.proveedor')}</label>
              <div className="flex gap-2">
                <Autocompletar<{ id: string; nombre: string; nif: string | null }> id="proveedor" className="min-w-0 flex-1" etiqueta={t('compras.proveedor')} placeholder={t('compras.buscarProveedor')} valor={texto}
                  url={(q) => `/e/${empresaId}/buscar?que=proveedores&q=${encodeURIComponent(q)}`} pintar={(x) => ({ titulo: x.nombre, detalle: x.nif ?? undefined })}
                  alEscribir={(v) => { eleccion.current++; setTexto(v); if (d.contactoId) cambiar({ contactoId: null }) }} alElegir={(x) => { setTexto(x.nombre); ponerProveedor(x.id) }}
                  crear={{ texto: t('compras.crearProveedor'), hacer: () => setCreando(d.contactoId ? '' : texto) }} />
                <Boton aria-label={t('compras.crearProveedor')} title={t('compras.crearProveedor')} className="px-3" onClick={() => setCreando(d.contactoId ? '' : texto)}><UserRoundPlus size={17} aria-hidden /></Boton>
              </div>
              {leido && !texto.trim() && <div className="mt-2 flex animate-aparecer flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-tinte p-3 text-sm"><p className="min-w-0 flex-1 basis-48">{t('escaner.proveedorNuevo', { nombre: nombreLeido! })}</p><Boton className="min-h-9 px-4 py-1" onClick={() => setCreando(nombreLeido)}><UserRoundPlus size={16} aria-hidden />{t('escaner.crearlo')}</Boton></div>}</Duda_>
            <Entrada id="numero" duda={dudar('numero')} className="sm:col-span-3" etiqueta={t(tique ? 'compras.numeroTique' : 'compras.numero')} opcional={tique} value={d.numero} error={err('numero')} autoComplete="off" alCambiar={(numero) => cambiar({ numero })} />
            <Entrada id="total" duda={dudar('total')} className="sm:col-span-3" etiqueta={t('compras.total')} ayuda={t('compras.totalAyuda')} value={d.total} error={err('total')} inputMode="decimal" autoComplete="off" alCambiar={(x) => cambiar({ total: x })} />
            <Entrada id="fecha" duda={dudar('fecha')} className="sm:col-span-3" etiqueta={t('compras.fecha')} type="date" value={d.fecha} error={err('fecha')} alCambiar={(fecha) => { if (fecha) cambiar((a) => ({ fecha, pagadoFecha: a.pagadoFecha === a.fecha ? fecha : a.pagadoFecha })) }} />
            {!tique && <Entrada id="vence" duda={dudar('vence')} className="sm:col-span-3" etiqueta={t('compras.vence')} opcional type="date" value={d.vence ?? ''} error={err('vence')} alCambiar={(x) => cambiar({ vence: x || null, venceSolo: false })} />}
            {tique && <label className="flex min-h-10 animate-aparecer items-center gap-2.5 self-end sm:col-span-3"><input type="checkbox" checked={d.conDatos} onChange={(e) => cambiar({ conDatos: e.target.checked })} className="size-5 shrink-0 accent-principal" />{t('compras.conDatos')}</label>}
            {dudoso && <div role="note" className="animate-aparecer rounded-xl bg-aviso-fondo p-3.5 text-sm sm:col-span-6"><p className="font-medium text-aviso">{t('compras.avisoTique')}</p><Boton className="mt-2 min-h-9 px-3 py-1" onClick={() => cambiar((a) => ({ lineas: a.lineas.map((l) => ({ ...l, deduciblePct: '0' })) }))}>{t('compras.noDeducir')}</Boton></div>}
          </Panel>

          <Panel>
            <h2 className="mb-3 text-lg font-semibold">{t('compras.enQue')}</h2>
            <div className="flex flex-col gap-4" onChange={(e) => { if (/^(base|iva|cuota)-/.test((e.target as HTMLElement).id)) visto('lineas') }}>{d.lineas.map((l, i) => {
              const fallos = ['concepto', 'base', 'cuota', 'deduciblePct', 'reparto'].map((k) => err(`lineas.${i}.${k}`)).filter(Boolean), otra = !(DEDUCIBLES as readonly string[]).includes(l.deduciblePct)
              return (
                <div key={l.k} role="group" aria-label={t('compras.linea', { n: i + 1 })} className="animate-aparecer border-b border-linea pb-4 last:border-0 last:pb-0">
                  <div className="grid grid-cols-12 items-end gap-2">
                    <Duda_ {...dudar('cuenta')} className="col-span-12 self-start sm:col-span-6"><span className={pequena} aria-hidden>{t('compras.cuenta')}</span>
                      <Autocompletar<{ id: string; codigo: string; nombre: string }> etiqueta={t('compras.cuenta')} placeholder={t('compras.cuentaAyuda')} valor={l.nombreCuenta} url={(q) => `/e/${empresaId}/buscar?que=cuentas-gasto&q=${encodeURIComponent(l.cuenta ? '' : q)}`}
                        pintar={(x) => ({ titulo: x.nombre, detalle: x.codigo })} alEscribir={(v) => linea(l.k, { nombreCuenta: v, cuenta: '' })} alElegir={(x) => { visto('cuenta'); linea(l.k, { cuenta: x.codigo, nombreCuenta: x.nombre }) }} /></Duda_>
                    <div className="col-span-12 self-start sm:col-span-6"><label htmlFor={`concepto-${l.k}`} className={pequena}>{t('compras.concepto')}</label><input id={`concepto-${l.k}`} value={l.concepto} autoComplete="off" onChange={(e) => linea(l.k, { concepto: e.target.value })} className={estiloEntrada} /></div>
                    <div className="col-span-6 sm:col-span-3"><label htmlFor={`base-${l.k}`} className={pequena}>{t('compras.base')}</label><input id={`base-${l.k}`} inputMode="decimal" autoComplete="off" value={l.base} aria-invalid={err(`lineas.${i}.base`) ? true : undefined} onChange={(e) => linea(l.k, { base: e.target.value, baseSola: !e.target.value.trim() })} className={cx(estiloEntrada, dudas.has('lineas') && marcado, 'text-right tabular-nums')} /></div>
                    <div className="col-span-6 sm:col-span-3"><label htmlFor={`iva-${l.k}`} className={pequena}>{t('ventas.iva')}</label><select id={`iva-${l.k}`} value={l.iva} onChange={(e) => linea(l.k, { iva: e.target.value, cuotaPropia: false })} className={cx(estiloEntrada, 'px-2', dudas.has('lineas') && marcado)}>{ivas.map((x) => <option key={x.clave} value={x.clave}>{x.nombre}</option>)}</select></div>
                    <div className="col-span-5 sm:col-span-2"><label htmlFor={`cuota-${l.k}`} className={pequena}>{t('compras.cuota')}</label><input id={`cuota-${l.k}`} inputMode="decimal" autoComplete="off" value={l.cuota} disabled={d.regimen !== 'nacional' || !Number(pct(l.iva))} aria-invalid={err(`lineas.${i}.cuota`) ? true : undefined} onChange={(e) => linea(l.k, { cuota: e.target.value, cuotaPropia: !!e.target.value.trim(), baseSola: false })} className={cx(estiloEntrada, dudas.has('lineas') && marcado, 'px-2 text-right tabular-nums disabled:opacity-60')} /></div>
                    <div className="col-span-5 sm:col-span-3"><label htmlFor={`deducible-${l.k}`} className={pequena}>{t('compras.deducible')}</label><select id={`deducible-${l.k}`} value={otra ? 'otro' : l.deduciblePct} disabled={!Number(pct(l.iva))} onChange={(e) => linea(l.k, { deduciblePct: e.target.value === 'otro' ? '' : e.target.value })} className={cx(estiloEntrada, 'px-2 disabled:opacity-60')}>{DEDUCIBLES.map((x) => <option key={x} value={x}>{t(`deducibles.d${x}`)}</option>)}<option value="otro">{t('deducibles.otro')}</option></select></div>
                    <button type="button" aria-label={t('ventas.quitarLinea', { n: i + 1 })} onClick={() => cambiar((a) => ({ lineas: a.lineas.length > 1 ? a.lineas.filter((x) => x.k !== l.k) : [vacia()] }))} className="col-span-2 grid min-h-10 place-items-center rounded-full text-suave pulsable hover:bg-tinte hover:text-error sm:col-span-1"><Trash2 size={16} aria-hidden /></button>
                    {otra && <div className="col-span-12 flex animate-aparecer items-center gap-2 text-sm"><label htmlFor={`parte-${l.k}`}>{t('compras.deducibleParte')}</label><input id={`parte-${l.k}`} inputMode="decimal" autoComplete="off" value={l.deduciblePct} onChange={(e) => linea(l.k, { deduciblePct: e.target.value })} className={cx(estiloEntrada, 'w-20 text-right')} />%</div>}
                    <div className="col-span-12 -mx-1 flex flex-wrap items-center gap-2 empty:hidden"><PildorasEtiquetas reparto={l.reparto} /><ElegirEtiquetas valor={l.reparto} que={l.concepto || l.nombreCuenta || t('compras.linea', { n: i + 1 })} alGuardar={(reparto) => linea(l.k, { reparto })} /></div>
                  </div>
                  {dudas.has('lineas') && <p className="mt-1.5 text-sm font-medium text-aviso">{t('escaner.compruebaImportes')}</p>}
                  {l.deduciblePct === '50' && <p className="mt-1.5 animate-aparecer text-sm text-suave">{t('compras.mitadAyuda')}</p>}
                  {d.regimen === 'nacional' && l.base.trim() && cuotaRara(importes[i]!) && <p className="mt-1.5 animate-aparecer text-sm font-medium text-aviso">{t('compras.cuotaRara', { esperada: euros(cuotaDe(importes[i]!.base, importes[i]!.ivaPct)) })}</p>}
                  {fallos.map((f) => <Error_ key={f}>{f}</Error_>)}
                </div>
              )
            })}</div>
            <div className="mt-4 flex flex-wrap gap-2.5"><Boton onClick={() => cambiar((a) => {
              // La línea nueva propone lo que aún falta para llegar al total
              const ultima = a.lineas.at(-1)!, p = Number(pct(ultima.iva)), falta = leer(a.total) - suma.total
              const base = falta > 0n && d.regimen === 'nacional' && !d.retencion ? desdeTotal(falta, { ivaPct: p, retencionPct: 0, regimen: 'nacional' }).base : 0n
              return { lineas: [...a.lineas.map((l) => ({ ...l, baseSola: false })), vacia({ iva: ultima.iva, baseSola: false, ...(base ? { base: escribir(base) } : {}) })] }
            })}><Plus size={16} aria-hidden />{t('compras.otraLinea')}</Boton>
            {suma.base !== 0n && <RepartirPorcentaje alRepartir={(partes) => cambiar((a) => ({
              // Cada línea se parte en las mismas partes, y los céntimos que sobran van a la mayor: la suma no cambia
              lineas: a.lineas.filter((l) => l.base.trim()).flatMap((l) => {
                const pesos = partes.map((p) => p.peso), bases = repartir(leer(l.base), pesos), cuotas = repartir(leer(l.cuota), pesos)
                return partes.map((p, i) => vacia({ concepto: l.concepto, cuenta: l.cuenta, nombreCuenta: l.nombreCuenta, iva: l.iva, deduciblePct: l.deduciblePct, base: escribir(bases[i]!), cuota: escribir(cuotas[i]!), cuotaPropia: true, baseSola: false, reparto: p.etiqueta ? [...l.reparto.filter((x) => !p.grupo.includes(x.etiqueta)), { etiqueta: p.etiqueta, pct: '100' }] : l.reparto }))
              }),
            }))} />}</div>
          </Panel>

          <Panel>
            <h2 className="mb-3 text-lg font-semibold">{t('ventas.opciones')}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Duda_ {...dudar('pagado')}><label htmlFor="pagado" className={etiqueta}>{t('compras.pagado')}</label><select id="pagado" value={d.tarjetaId ? `tarjeta:${d.tarjetaId}` : d.pagadoMedio ?? ''} onChange={(e) => { const [medio, tarjeta] = e.target.value.split(':'); cambiar((a) => ({ pagadoMedio: (medio || null) as Estado['pagadoMedio'], tarjetaId: tarjeta ?? null, empleadoId: medio === 'empleado' ? a.empleadoId : null, pagadoFecha: medio ? a.pagadoFecha ?? a.fecha : null })) }} className={estiloEntrada}><option value="">{t('compras.sinPagar')}</option>{MEDIOS_PAGO.flatMap((x) => (x === 'tarjeta' ? personas.tarjetas.filter((k) => k.activa || k.id === d.tarjetaId).map((k) => <option key={k.id} value={`tarjeta:${k.id}`}>{t('compras.pagado_tarjeta', { nombre: k.nombre })}</option>) : [<option key={x} value={x}>{t(x === 'empleado' && personas.propio ? 'compras.pagado_yo' : `compras.pagado_${x}`)}</option>]))}</select></Duda_>
              {d.pagadoMedio && <Entrada id="pagadoFecha" className="animate-aparecer" etiqueta={t('compras.pagadoFecha')} type="date" value={d.pagadoFecha ?? d.fecha} error={err('pagadoFecha')} alCambiar={(x) => { if (x) cambiar({ pagadoFecha: x }) }} />}
              {d.pagadoMedio === 'empleado' && <div className="animate-aparecer sm:col-span-2">{!personas.propio && <ElegirPersona empresaId={empresaId} etiqueta={t('compras.quienPago')} personas={personas} valor={d.empleadoId} alElegir={(empleadoId) => cambiar({ empleadoId })} />}<p className={cx('text-sm text-suave', !personas.propio && 'mt-1.5')}>{t(personas.propio ? 'compras.empleadoAyudaYo' : 'compras.empleadoAyuda')}</p></div>}
              <Duda_ {...dudar('retencion')} className="sm:col-start-1"><label htmlFor="retencion" className={etiqueta}>{t('compras.retencion')}</label><select id="retencion" value={d.retencion ?? ''} onChange={(e) => cambiar({ retencion: e.target.value || null, retencionPropia: false })} className={estiloEntrada}><option value="">{t('ventas.sinRetencion')}</option>{retenciones.map((x) => <option key={x.clave} value={x.clave}>{x.nombre}</option>)}</select></Duda_>
              {d.retencion && <Entrada id="cuotaRetencion" className="animate-aparecer" etiqueta={t('compras.cuotaRetencion')} value={d.cuotaRetencion} error={err('cuotaRetencion')} inputMode="decimal" autoComplete="off" alCambiar={(x) => cambiar({ cuotaRetencion: x, retencionPropia: !!x.trim() })} />}
              <Duda_ {...dudar('regimen')} className="sm:col-span-2"><label htmlFor="regimen" className={etiqueta}>{t('compras.regimen')}</label><select id="regimen" value={d.regimen} aria-describedby="regimen-ayuda" onChange={(e) => cambiar({ regimen: e.target.value as Regimen })} className={estiloEntrada}>{REGIMENES.map((x) => <option key={x} value={x}>{t(`regimenes.${x}`)}</option>)}</select>{d.regimen !== 'nacional' && <p id="regimen-ayuda" className="mt-1.5 animate-aparecer text-sm text-suave">{t(`regimenesAyuda.${d.regimen}`)}</p>}</Duda_>
              <div className="sm:col-span-2"><label htmlFor="notas-gasto" className={etiqueta}>{t('compras.notas')}</label><textarea id="notas-gasto" rows={2} value={d.notas} onChange={(e) => cambiar({ notas: e.target.value })} className={estiloEntrada} /><Error_>{err('notas')}</Error_></div>
            </div>
          </Panel>
          {documento && resumen}
          {id && <div><Confirmar boton={t('comun.eliminar')} titulo={t('compras.eliminarTitulo')} texto={t('compras.eliminarTexto')} confirmar={t('comun.eliminar')} accion={async () => { await papelera(empresaId, (await soltar())!, true); return {} }} /></div>}
        </div>
        {!documento && <div className="lg:sticky lg:top-5 lg:col-span-2">{resumen}</div>}
      </div>

      <Dialogo titulo={t('compras.faltaTitulo')} abierto={abierto} alCambiar={setAbierto}>
        {(r.mensaje || Object.keys(r.errores).length > 0) && <Aviso tono="error">{r.mensaje ?? t('ventas.revisar')}</Aviso>}
        {fallo && <Aviso tono="error">{fallo}</Aviso>}
        {!comprobando && r.faltas.length > 0 && <ul className="flex list-disc flex-col gap-1.5 pl-5">{r.faltas.map((f) => <li key={f.cual}>{f.texto}</li>)}</ul>}
        <div className="mt-5 flex justify-end"><Boton tono="principal" onClick={() => setAbierto(false)}>{t('compras.entendido')}</Boton></div>
      </Dialogo>
      <Dialogo titulo={t('compras.nuevoProveedor')} abierto={creando !== null} alCambiar={(a) => { if (!a) setCreando(null) }}>
        <Formulario accion={nuevoProveedor.bind(null, empresaId)} boton={t('compras.crearProveedorBoton')} enviando={t('contactos.creando')} alTerminar={(x) => { setCreando(null); ponerProveedor(x.creado!.id) }}>
          {(x) => <CamposContacto r={x} breve inicial={leido && creando === nombreLeido
            ? { razonSocial: leido.nombre, nif: leido.nif ?? '', pais: leido.pais, direccion: leido.direccion ?? '', codigoPostal: leido.codigoPostal ?? '', municipio: leido.municipio ?? '', provincia: leido.provincia ?? '', tipo: leido.nif && esNifPersona(leido.nif) ? 'autonomo' : 'empresa' }
            : { razonSocial: creando ?? '', tipo: 'empresa' }} />}
        </Formulario>
      </Dialogo>
    </>
  )
}

const Suma = ({ k, v, fuerte }: { k: string; v: bigint; fuerte?: boolean }) => <div className={cx('flex justify-between gap-4', fuerte && 'mt-1 border-t border-linea pt-2 font-semibold')}><dt className={fuerte ? undefined : 'text-suave'}>{k}</dt><dd>{euros(v)}</dd></div>

const marcado = 'border-aviso bg-aviso-fondo'
/** Un dato que el lector no ha visto claro. */
function Duda_({ hay, alVer, className, children }: { hay: boolean; alVer: () => void; className?: string; children: ReactNode }) {
  return <div className={cx(className, hay && '[&_input]:border-aviso [&_input]:bg-aviso-fondo [&_select]:border-aviso [&_select]:bg-aviso-fondo')} onChange={alVer} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) alVer() }}>{children}{hay && <p className="mt-1 text-sm font-medium text-aviso">{t('escaner.comprueba')}</p>}</div>
}

function Entrada({ id, etiqueta: nombre, ayuda, opcional, error, className, alCambiar, duda = { hay: false, alVer: () => {} }, ...p }: { id: string; etiqueta: string; ayuda?: string; opcional?: boolean; error?: string; alCambiar: (v: string) => void; duda?: { hay: boolean; alVer: () => void } } & Omit<ComponentProps<'input'>, 'onChange'>) {
  const describe = [ayuda && `${id}-ayuda`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  return (
    <Duda_ {...duda} className={className}><label htmlFor={id} className={etiqueta}>{nombre}{opcional && <span className="font-normal text-suave"> ({t('comun.opcional')})</span>}</label>
      <input id={id} {...p} aria-invalid={error ? true : undefined} aria-describedby={describe} onChange={(e) => alCambiar(e.target.value)} className={estiloEntrada} />
      {ayuda && <p id={`${id}-ayuda`} className="mt-1 text-sm text-suave">{ayuda}</p>}{error && <p id={`${id}-error`} className="mt-1 text-sm font-medium text-error">{error}</p>}</Duda_>
  )
}

export const EditorNuevo = ({ origen, ...p }: Omit<Props, 'id' | 'alCrear'> & { origen: string }) => <Nuevo origen={origen} ruta={`/e/${p.empresaId}/compras/gastos/nuevo`} pintar={(alCrear) => <Editor {...p} id={null} alCrear={alCrear} />} />
