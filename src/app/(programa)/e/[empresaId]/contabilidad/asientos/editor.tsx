'use client'
import { CircleCheck, Plus, Save, Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition, type KeyboardEvent } from 'react'
import { Autocompletar } from '@/componentes/autocompletar'
import { Confirmar } from '@/componentes/confirmar'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario, type Resultado } from '@/componentes/formulario'
import { Girando } from '@/componentes/movimiento'
import { Aviso, Boton, Campo, cx, estiloBoton, estiloEntrada, Panel } from '@/componentes/ui'
import type { EntradaAsiento } from '@/modulos/contabilidad/esquema'
import { buscarCuentas } from '@/modulos/contabilidad/buscar'
import { significado } from '@/modulos/contabilidad/significados'
import type { ApuntePlantilla, CuentaOpcion } from '@/modulos/contabilidad/tipos'
import { aCentimos, aEuros, euros, leerNumero, paraEditar, sumar } from '@/modulos/dinero/calculo'
import { t } from '@/textos'
import { crearPlantilla, guardar, quitarPlantilla } from './acciones'

export type PlantillaLista = { id: string; nombre: string; concepto: string; apuntes: ApuntePlantilla[] }
type Linea = ApuntePlantilla & { k: number; /** Lo que se ve en el campo de la cuenta. */ texto: string }
type Estado = { fecha: string; concepto: string; lineas: Linea[] }
type Props = { empresaId: string; id: string | null; inicial: { fecha: string; concepto: string; apuntes: ApuntePlantilla[] }; cuentas: CuentaOpcion[]; plantillas: PlantillaLista[]; /** Solo en uno nuevo y vacío: recupera lo que se quedó a medias. */ recuperar?: boolean; /** Son los saldos iniciales: se guardan de otra manera y no llevan concepto. */ saldos?: (id: string | null, datos: EntradaAsiento) => Promise<Resultado> }

let clave = 0
const centimos = (x: string) => { const n = leerNumero(x); return n && n.decimalPlaces() <= 2 && n.gte(0) ? aCentimos(n) : 0n }
const abs = (x: bigint) => (x < 0n ? -x : x)

export function EditorAsiento({ empresaId, id, inicial, cuentas, plantillas, recuperar, saldos }: Props) {
  const router = useRouter(), form = useRef<HTMLFormElement>(null), guardado = `asiento-${empresaId}`
  const [nombres] = useState(() => new Map(cuentas.map((x) => [x.codigo, x.nombre])))
  const aLineas = (lista: ApuntePlantilla[], minimo = 3): Linea[] => [...lista, ...Array.from({ length: Math.max(0, minimo - lista.length) }, () => ({ cuenta: '', debe: '', haber: '' }))].map((x) => ({ ...x, k: ++clave, texto: x.cuenta && nombres.has(x.cuenta) ? `${x.cuenta} ${nombres.get(x.cuenta)}` : x.cuenta }))
  const [d, setD] = useState<Estado>(() => ({ fecha: inicial.fecha, concepto: inicial.concepto, /* En los saldos queda una libre: casi siempre falta alguna cuenta */ lineas: aLineas(inicial.apuntes, saldos ? Math.max(3, inicial.apuntes.length + 1) : 3) }))
  const [errores, setErrores] = useState<Record<string, string>>({}), [fallo, setFallo] = useState(''), [hecho, setHecho] = useState(''), [vuelve, setVuelve] = useState(false)
  const [pendiente, empezar] = useTransition(), [plantilla, setPlantilla] = useState(false)

  const cambiar = (x: Partial<Estado>) => { setHecho(''); setVuelve(false); const nuevo = { ...d, ...x }; setD(nuevo); if (recuperar) sessionStorage.setItem(guardado, JSON.stringify(nuevo)) }
  const linea = (k: number, x: Partial<Linea>) => {
    const lineas = d.lineas.map((l) => (l.k === k ? { ...l, ...x } : l)), ultima = lineas.at(-1)!
    // Siempre queda una línea libre para seguir escribiendo
    cambiar({ lineas: ultima.cuenta || ultima.debe || ultima.haber ? [...lineas, ...aLineas([], 1)] : lineas })
    setErrores({})
  }
  useEffect(() => {
    if (!recuperar) return
    queueMicrotask(() => {
      try {
        const x = JSON.parse(sessionStorage.getItem(guardado) ?? 'null') as Estado | null
        if (x?.lineas.some((l) => l.cuenta || l.debe || l.haber)) { setD({ ...x, lineas: x.lineas.map((l) => ({ ...l, k: ++clave })) }); setVuelve(true) }
      } catch { /* Si no se entiende lo guardado, se empieza de cero */ }
    })
  }, [recuperar, guardado])

  const dif = sumar(d.lineas.map((l) => centimos(l.debe) - centimos(l.haber))), total = sumar(d.lineas.map((l) => centimos(l.debe))), hay = d.lineas.some((l) => centimos(l.debe) || centimos(l.haber))
  const ponerFalta = (k?: number) => {
    const suya = d.lineas.find((l) => l.k === k), falta = dif - (suya ? centimos(suya.debe) - centimos(suya.haber) : 0n)
    const donde = suya ?? d.lineas.find((l) => l.cuenta && !l.debe && !l.haber) ?? d.lineas.find((l) => !l.cuenta && !l.debe && !l.haber)
    if (donde && falta) linea(donde.k, { debe: falta < 0n ? paraEditar(aEuros(-falta), 2) : '', haber: falta > 0n ? paraEditar(aEuros(falta), 2) : '' })
  }
  const vaciar = () => { sessionStorage.removeItem(guardado); setD({ fecha: d.fecha, concepto: '', lineas: aLineas([]) }); setErrores({}); setFallo(''); setVuelve(false); setHecho('') }
  const enfocar = (nombre: string) => setTimeout(() => form.current?.querySelector<HTMLInputElement>(nombre)?.focus(), 0)

  const enviar = (otro: boolean) => empezar(async () => {
    const llenas = d.lineas.filter((l) => l.texto.trim() || l.debe.trim() || l.haber.trim())
    setFallo(''); setHecho('')
    const r = await (saldos ?? guardar.bind(null, empresaId))(id, { fecha: d.fecha, concepto: d.concepto, apuntes: llenas.map(({ cuenta, debe, haber }) => ({ cuenta, debe, haber })) }).catch(() => ({ ok: false, mensaje: t('comun.errorInesperado'), errores: undefined }))
    if (!r.ok) {
      setErrores(Object.fromEntries(Object.entries(r.errores ?? {}).map(([x, v]) => { const m = x.match(/^apuntes\.(\d+)\.(.+)$/); return [m ? `${llenas[Number(m[1])]?.k}.${m[2]}` : x, v] })))
      setFallo(r.errores?.apuntes ?? r.mensaje ?? '')
      return void enfocar('[aria-invalid="true"]')
    }
    sessionStorage.removeItem(guardado)
    if (!otro) return router.push(`/e/${empresaId}/contabilidad/asientos`)
    vaciar(); setHecho(t('manuales.guardado')); enfocar('#concepto')
  })

  const tecla = (e: KeyboardEvent<HTMLFormElement>) => {
    const x = e.target as HTMLElement
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!pendiente && !id) enviar(!saldos); return }
    if (!(x instanceof HTMLInputElement)) return
    if (e.key === 'Enter') {
      e.preventDefault()
      const todos = [...form.current!.querySelectorAll<HTMLInputElement>('input')]
      // Después del importe del Debe no hace falta pasar por el Haber de la misma línea
      const salto = x.dataset.lado === 'debe' && x.value.trim() ? 2 : 1
      todos[todos.indexOf(x) + salto]?.focus()
    } else if (e.key === '=' && x.dataset.linea) { e.preventDefault(); ponerFalta(Number(x.dataset.linea)) }
  }

  const aPlantilla = d.lineas.filter((l) => l.cuenta).map(({ cuenta, debe, haber }) => ({ cuenta, debe, haber }))
  const importe = (l: Linea, lado: 'debe' | 'haber', n: number) => {
    const error = errores[`${l.k}.${lado}`]
    return <div className="min-w-0"><label className="mb-1 block text-sm text-suave sm:sr-only" htmlFor={`${lado}-${l.k}`}>{t(`contabilidad.${lado}`)}<span className="sr-only"> {t('manuales.deLinea', { n })}</span></label>
      <input id={`${lado}-${l.k}`} data-linea={l.k} data-lado={lado} inputMode="decimal" autoComplete="off" value={l[lado]} aria-invalid={error ? true : undefined} className={cx(estiloEntrada, 'text-right tabular-nums')} onChange={(e) => linea(l.k, { [lado]: e.target.value, ...(e.target.value.trim() ? { [lado === 'debe' ? 'haber' : 'debe']: '' } : {}) })} />
      {error && <p className="mt-1 text-sm font-medium text-error">{error}</p>}</div>
  }

  return (<>
    <form ref={form} noValidate onKeyDown={tecla} onSubmit={(e) => { e.preventDefault(); enviar(false) }} className="flex flex-col gap-5">
      {vuelve && <p role="status" className="flex flex-wrap items-center gap-3 rounded-xl bg-tinte px-4 py-2.5">{t('empresa.borrador')}<button type="button" onClick={vaciar} className="rounded font-semibold text-principal hover:underline">{t('manuales.deCero')}</button></p>}
      <Panel>
        <div className="grid gap-4 sm:grid-cols-[11rem_minmax(0,1fr)]">
          <Campo nombre="fecha" etiqueta={t(saldos ? 'saldos.fecha' : 'contabilidad.fecha')} type="date" value={d.fecha} error={errores.fecha} onChange={(e) => cambiar({ fecha: e.target.value })} />
          {!saldos && <Campo nombre="concepto" etiqueta={t('manuales.concepto')} placeholder={t('manuales.conceptoEjemplo')} autoComplete="off" value={d.concepto} error={errores.concepto} onChange={(e) => cambiar({ concepto: e.target.value })} />}
        </div>
        {!id && plantillas.length > 0 && <div className="mt-4 flex flex-wrap items-center gap-2"><span className="text-sm text-suave">{t('manuales.usar')}</span>{plantillas.map((p) => (
          <span key={p.id} className="inline-flex items-center rounded-full border border-linea"><button type="button" className="min-h-9 rounded-full pr-1 pl-3.5 text-sm font-medium pulsable hover:text-principal" onClick={() => { cambiar({ concepto: p.concepto, lineas: aLineas(p.apuntes, p.apuntes.length + 1) }); setErrores({}) }}>{p.nombre}</button>
            <Confirmar boton={t('manuales.borrarPlantilla')} titulo={t('manuales.borrarTitulo', { nombre: p.nombre })} texto={t('manuales.borrarTexto')} confirmar={t('manuales.borrarPlantilla')} accion={() => quitarPlantilla(empresaId, p.id)} disparador={<button type="button" aria-label={`${t('manuales.borrarPlantilla')} ${p.nombre}`} className="grid size-9 pulsable place-items-center rounded-full text-suave hover:text-error"><Trash2 size={13} aria-hidden /></button>} /></span>
        ))}</div>}
        <div className="mt-5 hidden grid-cols-[minmax(0,1fr)_8rem_8rem_2.5rem] gap-2.5 border-b border-linea pb-1.5 text-sm text-suave sm:grid" aria-hidden><span>{t('contabilidad.cuenta')}</span><span className="pr-3.5 text-right">{t('contabilidad.debe')}</span><span className="pr-3.5 text-right">{t('contabilidad.haber')}</span></div>
        <ul className="mt-4 flex flex-col divide-y divide-linea sm:mt-2 sm:divide-y-0">{d.lineas.map((l, i) => {
          const error = errores[`${l.k}.cuenta`], n = i + 1
          return (
            <li key={l.k} className="grid animate-aparecer grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.5rem] items-start gap-2.5 py-3 sm:grid-cols-[minmax(0,1fr)_8rem_8rem_2.5rem] sm:py-1.5">
              <div className="col-span-3 min-w-0 sm:col-span-1" onKeyDownCapture={(e) => { if (e.key === '=') { e.preventDefault(); e.stopPropagation(); ponerFalta(l.k) } }}>
                <Autocompletar<CuentaOpcion & { id: string }> etiqueta={`${t('contabilidad.cuenta')} ${t('manuales.deLinea', { n })}`} placeholder={t('manuales.cuentaEjemplo')} valor={l.texto} invalido={!!error} alEscribir={(texto) => linea(l.k, { texto, cuenta: '' })} alElegir={(x) => linea(l.k, { cuenta: x.codigo, texto: `${x.codigo} ${x.nombre}` })} buscar={(q) => buscarCuentas(cuentas, q).map((x) => ({ ...x, id: x.codigo }))} pintar={(x) => ({ titulo: x.nombre, detalle: x.codigo })} />
                {error ? <p className="mt-1 text-sm font-medium text-error">{error}</p> : l.cuenta && <p className="mt-1 animate-aparecer px-1 text-sm text-suave">{significado(l.cuenta)}</p>}
              </div>
              {importe(l, 'debe', n)}{importe(l, 'haber', n)}
              <button type="button" tabIndex={-1} aria-label={t('manuales.quitar', { n })} disabled={d.lineas.length < 3} onClick={() => cambiar({ lineas: d.lineas.filter((x) => x.k !== l.k) })} className="grid size-10 pulsable place-items-center self-end rounded-full text-suave hover:bg-error-fondo hover:text-error disabled:invisible sm:self-start"><Trash2 size={15} aria-hidden /></button>
            </li>
          )
        })}</ul>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-linea pt-4">
          <p role="status" className={cx('flex min-w-0 flex-1 basis-52 items-center gap-2 font-medium', !hay ? 'text-suave' : dif ? 'text-aviso' : 'text-correcto')}>{!hay ? t('manuales.regla') : dif ? t('manuales.faltan', { importe: euros(abs(dif)), lado: t(dif > 0n ? 'contabilidad.haber' : 'contabilidad.debe') }) : <><CircleCheck size={17} aria-hidden />{t('manuales.cuadra', { total: euros(total) })}</>}</p>
          <Boton disabled={!dif} onClick={() => ponerFalta()}>{t('manuales.ponerFalta')}</Boton>
        </div>
      </Panel>
      {fallo && <Aviso tono="error">{fallo}</Aviso>}
      {hecho && <Aviso tono="correcto">{hecho}</Aviso>}
      <div className="flex flex-wrap items-center gap-2.5">
        <button type="submit" disabled={pendiente} className={estiloBoton({ tono: 'principal' })}>{pendiente ? <Girando /> : <Save size={16} aria-hidden />}{t(saldos ? (id ? 'saldos.guardarCambios' : 'saldos.guardar') : id ? 'manuales.guardarCambios' : 'manuales.guardar')}</button>
        {!id && !saldos && <Boton disabled={pendiente} onClick={() => enviar(true)}><Plus size={16} aria-hidden />{t('manuales.otro')}</Boton>}
        {aPlantilla.length > 0 && !saldos && <Boton tono="discreto" onClick={() => setPlantilla(true)}>{t('manuales.comoPlantilla')}</Boton>}
        {!id && !saldos && <p className="hidden basis-full text-sm text-suave sm:block">{([['Intro', 'teclaIntro'], ['=', 'teclaIgual'], ['Ctrl + Intro', 'teclaCtrl']] as const).map(([k, x]) => <span key={k} className="mr-4 whitespace-nowrap"><kbd className="rounded-md border border-linea bg-panel px-1.5 py-0.5 font-sans">{k}</kbd> {t(`manuales.${x}`)}</span>)}</p>}
      </div>
    </form>
    {/* Fuera del formulario: lleva el suyo dentro */}
    <Dialogo titulo={t('manuales.comoPlantilla')} descripcion={t('manuales.plantillaTexto')} abierto={plantilla} alCambiar={setPlantilla}>
        <Formulario accion={crearPlantilla.bind(null, empresaId, { concepto: d.concepto, apuntes: aPlantilla })} boton={t('manuales.guardarPlantilla')} alTerminar={() => { setPlantilla(false); setHecho(t('manuales.plantillaHecha')) }}>{(r) => <Campo nombre="nombre" etiqueta={t('manuales.plantillaNombre')} autoComplete="off" defaultValue={r.valores?.nombre} error={r.errores?.nombre} />}</Formulario>
    </Dialogo>
  </>)
}
