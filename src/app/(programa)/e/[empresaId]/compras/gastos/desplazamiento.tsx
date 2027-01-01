'use client'
import { Car, Check, CircleAlert, CircleCheck, Trash2, TriangleAlert, Utensils } from 'lucide-react'
import { useCallback, useState, useTransition } from 'react'
import { useBorrador } from '@/componentes/borrador'
import { Confirmar } from '@/componentes/confirmar'
import { Dialogo } from '@/componentes/dialogo'
import Link from '@/componentes/enlace'
import { Girando } from '@/componentes/movimiento'
import { Nuevo } from '@/componentes/nuevo'
import { Aviso, Boton, cx, estiloEntrada, Panel } from '@/componentes/ui'
import { calcularTramo, limiteDe } from '@/modulos/compras/dietas'
import type { TipoTramo } from '@/modulos/compras/tipos'
import type { EntradaDesplazamiento } from '@/modulos/desplazamientos/esquema'
import { euros, leerNumero, numero, paraEditar, sumar } from '@/modulos/dinero/calculo'
import { t } from '@/textos'
import { confirmar, guardarViaje, papelera, type GastoGuardado } from './acciones'
import { ElegirPersona, type Personas } from './persona'

type Fila = EntradaDesplazamiento['tramos'][number] & { k: number }
type Estado = Omit<EntradaDesplazamiento, 'tramos'> & { tramos: Fila[] }
type Props = { empresaId: string; id: string | null; hoy: string; inicial: EntradaDesplazamiento; primera: GastoGuardado; personas: Personas; /** Quien está usando el programa. */ nombre: string; alCrear?: (direccion: string) => void }

let clave = 0
const pequena = 'mb-1 block text-sm text-suave'
const precioDe = (x: Pick<Fila, 'tipo' | 'noche' | 'extranjero'>) => paraEditar(limiteDe(x), 2)
const nueva = (tipo: TipoTramo, fecha: string, x: Partial<Fila> = {}): Fila => ({ k: ++clave, tipo, fecha, lugar: '', motivo: '', cantidad: tipo === 'dieta' ? '1' : '', noche: false, extranjero: false, precio: precioDe({ tipo, noche: false, extranjero: false }), ...x })
const calcular = (x: Fila) => calcularTramo({ ...x, cantidad: leerNumero(x.cantidad)?.abs() ?? 0, precio: leerNumero(x.precio)?.abs() ?? 0 })

/** Kilómetros y dietas de una persona. No hay proveedor ni IVA: la empresa se lo debe a ella. */
export function Viaje({ empresaId, id: idInicial, hoy, inicial, primera, personas, nombre, alCrear }: Props) {
  const ruta = `/e/${empresaId}/compras/gastos`
  const [inicio] = useState<Estado>(() => ({ ...inicial, tramos: inicial.tramos.length ? inicial.tramos.map((x) => ({ ...x, k: ++clave })) : [nueva('km', hoy)] }))
  const [conPrimera] = useState(primera)
  const enviarlo = useCallback((id: string | null, d: Estado) => guardarViaje(empresaId, id, { ...d, tramos: d.tramos.map(({ tipo, fecha, lugar, motivo, cantidad, precio, noche, extranjero }) => ({ tipo, fecha, lugar, motivo, cantidad, precio, noche, extranjero })) }), [empresaId])
  const nacer = useCallback((id: string) => { alCrear?.(`${ruta}/${id}`); return `${ruta}/${id}` }, [alCrear, ruta])
  const { d, id, r, estado, cambiar, enviar, soltar } = useBorrador<Estado, GastoGuardado>({ inicial: inicio, id: idInicial, primera: conPrimera, guardar: enviarlo, alCrear: nacer })
  const fila = (k: number, x: Partial<Fila>) => cambiar((a) => ({ tramos: a.tramos.map((y) => {
    if (y.k !== k) return y
    const n = { ...y, ...x }
    // El precio propuesto es el límite que no tributa. Si se ha escrito otro, no se toca
    return y.precio === precioDe(y) && !('precio' in x) ? { ...n, precio: precioDe(n) } : n
  }) }))
  // La fila nueva hereda el día, el lugar y el motivo: suele ser el mismo viaje
  const otra = (tipo: TipoTramo) => cambiar((a) => { const u = a.tramos.at(-1); return { tramos: [...a.tramos, nueva(tipo, u?.fecha ?? hoy, u && { motivo: u.motivo })] } })

  const cuentas = d.tramos.map(calcular), total = sumar(cuentas.map((x) => x.importe)), exceso = sumar(cuentas.map((x) => x.exceso)), dietas = d.tramos.some((x) => x.tipo === 'dieta')
  const [confirmando, empezar] = useTransition(), [abierto, setAbierto] = useState(false), [fallo, setFallo] = useState('')
  const hacer = () => empezar(async () => {
    setFallo('')
    const g = await enviar() ?? r
    if (g.mensaje || Object.keys(g.errores).length || g.faltas.length) return setAbierto(true)
    const x = await confirmar(empresaId, g.id!)
    if (x?.mensaje) { setFallo(x.mensaje); setAbierto(true) }
  })
  const comprobando = estado === 'pendiente' || estado === 'guardando'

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
        <p className="flex items-start gap-2 font-semibold text-aviso"><TriangleAlert size={17} className="mt-0.5 shrink-0" aria-hidden />{t('viajes.duplicado')}</p>
        <ul className="mt-1.5 flex flex-col gap-1 pl-6">{r.duplicados.map((x) => <li key={x.id}>{x.ajeno ? x.texto : <Link href={`${ruta}/${x.id}`} className="font-medium text-principal underline">{x.texto}</Link>}</li>)}</ul>
        <label className="mt-2 flex min-h-10 items-center gap-2.5 pl-6"><input type="checkbox" checked={d.noDuplicado} onChange={(e) => cambiar({ noDuplicado: e.target.checked })} className="size-5 accent-principal" />{t('viajes.noDuplicado')}</label>
      </div>}

      <div className="grid items-start gap-5 lg:grid-cols-5">
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-3">
          <Panel>{personas.propio ? <><p className="font-medium">{nombre}</p><p className="mt-1 text-sm text-suave">{t('viajes.yo')}</p></> : <ElegirPersona empresaId={empresaId} etiqueta={t('viajes.persona')} personas={personas} valor={d.empleadoId} alElegir={(empleadoId) => cambiar({ empleadoId })} />}</Panel>
          <Panel>
            <h2 className="mb-3 text-lg font-semibold">{t('viajes.filas')}</h2>
            <div className="flex flex-col gap-4">{d.tramos.map((x, i) => {
              const km = x.tipo === 'km', c = cuentas[i]!, fallos = ['fecha', 'lugar', 'motivo', 'cantidad', 'precio'].map((k) => r.errores[`tramos.${i}.${k}`]).filter(Boolean)
              const mal = (k: string) => (r.errores[`tramos.${i}.${k}`] ? true : undefined)
              return (
                <div key={x.k} role="group" aria-label={t('viajes.fila', { n: i + 1 })} className="animate-aparecer border-b border-linea pb-4 last:border-0 last:pb-0">
                  <div className="mb-2 flex items-center gap-2 font-medium">{km ? <Car size={17} className="text-principal" aria-hidden /> : <Utensils size={17} className="text-principal" aria-hidden />}{t(`viajes.${x.tipo}`)}<output className="ml-auto tabular-nums">{euros(c.importe)}</output>
                    <button type="button" aria-label={t('viajes.quitar', { n: i + 1 })} onClick={() => cambiar((a) => ({ tramos: a.tramos.filter((y) => y.k !== x.k) }))} className="-my-2 grid size-10 place-items-center rounded-full text-suave pulsable hover:bg-tinte hover:text-error"><Trash2 size={16} aria-hidden /></button></div>
                  <div className="grid grid-cols-12 items-end gap-2">
                    <div className="col-span-12 sm:col-span-4"><label htmlFor={`fecha-${x.k}`} className={pequena}>{t(km ? 'viajes.fecha' : 'viajes.fechaDieta')}</label><input id={`fecha-${x.k}`} type="date" value={x.fecha} onChange={(e) => { if (e.target.value) fila(x.k, { fecha: e.target.value }) }} className={estiloEntrada} /></div>
                    <div className="col-span-6 sm:col-span-4"><label htmlFor={`cantidad-${x.k}`} className={pequena}>{t(km ? 'viajes.cuantosKm' : 'viajes.cuantosDias')}</label><input id={`cantidad-${x.k}`} inputMode="decimal" autoComplete="off" value={x.cantidad} aria-invalid={mal('cantidad')} onChange={(e) => fila(x.k, { cantidad: e.target.value })} className={cx(estiloEntrada, 'text-right tabular-nums')} /></div>
                    <div className="col-span-6 sm:col-span-4"><label htmlFor={`precio-${x.k}`} className={pequena}>{t(km ? 'viajes.precioKm' : 'viajes.precioDia')}</label><input id={`precio-${x.k}`} inputMode="decimal" autoComplete="off" value={x.precio} aria-invalid={mal('precio')} onChange={(e) => fila(x.k, { precio: e.target.value })} className={cx(estiloEntrada, 'text-right tabular-nums')} /></div>
                    <div className="col-span-12 sm:col-span-6"><label htmlFor={`lugar-${x.k}`} className={pequena}>{t(km ? 'viajes.ruta' : 'viajes.lugar')}</label><input id={`lugar-${x.k}`} autoComplete="off" placeholder={t(km ? 'viajes.rutaEjemplo' : 'viajes.lugarEjemplo')} value={x.lugar} onChange={(e) => fila(x.k, { lugar: e.target.value })} className={estiloEntrada} /></div>
                    <div className="col-span-12 sm:col-span-6"><label htmlFor={`motivo-${x.k}`} className={pequena}>{t('viajes.motivo')}</label><input id={`motivo-${x.k}`} autoComplete="off" placeholder={t('viajes.motivoEjemplo')} value={x.motivo} onChange={(e) => fila(x.k, { motivo: e.target.value })} className={estiloEntrada} /></div>
                    {!km && <div className="col-span-12 flex flex-wrap gap-x-5">{(['noche', 'extranjero'] as const).map((k) => <label key={k} className="flex min-h-10 items-center gap-2.5"><input type="checkbox" checked={x[k]} onChange={(e) => fila(x.k, { [k]: e.target.checked })} className="size-5 shrink-0 accent-principal" />{t(`viajes.${k}`)}</label>)}</div>}
                  </div>
                  {c.exceso > 0n && <p className="mt-1.5 animate-aparecer text-sm font-medium text-aviso">{t('viajes.exceso', { importe: euros(c.exceso), limite: `${numero(limiteDe(x), 2)} €` })}</p>}
                  {fallos.map((f) => <p key={f} className="mt-1 text-sm font-medium text-error">{f}</p>)}
                </div>
              )
            })}</div>
            {dietas && <p className="mt-3 animate-aparecer text-sm text-suave">{t('viajes.municipio')}</p>}
            <div className="mt-4 flex flex-wrap gap-2.5"><Boton onClick={() => otra('km')}><Car size={16} aria-hidden />{t('viajes.masKm')}</Boton><Boton onClick={() => otra('dieta')}><Utensils size={16} aria-hidden />{t('viajes.masDieta')}</Boton></div>
          </Panel>
          <Panel><label htmlFor="notas-viaje" className="mb-1.5 block font-medium">{t('compras.notas')}</label><textarea id="notas-viaje" rows={2} value={d.notas} onChange={(e) => cambiar({ notas: e.target.value })} className={estiloEntrada} /></Panel>
          {id && <div><Confirmar boton={t('comun.eliminar')} titulo={t('viajes.eliminarTitulo')} texto={t('compras.eliminarTexto')} confirmar={t('comun.eliminar')} accion={async () => { await papelera(empresaId, (await soltar())!, true); return {} }} /></div>}
        </div>
        <div className="flex flex-col gap-4 lg:sticky lg:top-5 lg:col-span-2">
          <div className="flex items-baseline justify-between gap-4 rounded-panel bg-principal p-5 text-sobre-principal"><span className="text-lg">{t(personas.propio ? 'viajes.totalYo' : 'viajes.total')}</span><output aria-live="polite" className="text-2xl font-semibold tracking-tight tabular-nums">{euros(total)}</output></div>
          {total > 0n && (exceso ? <p role="note" className="flex animate-aparecer items-start gap-2 rounded-xl bg-aviso-fondo p-3.5 font-medium text-aviso"><TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />{t('viajes.excesoTotal', { importe: euros(exceso) })}</p>
            : <p className="flex animate-aparecer items-center gap-2 font-medium text-correcto"><CircleCheck size={17} aria-hidden />{t('viajes.exento')}</p>)}
        </div>
      </div>

      <Dialogo titulo={t('compras.faltaTitulo')} abierto={abierto} alCambiar={setAbierto}>
        {(r.mensaje || Object.keys(r.errores).length > 0) && <Aviso tono="error">{r.mensaje ?? t('ventas.revisar')}</Aviso>}
        {fallo && <Aviso tono="error">{fallo}</Aviso>}
        {!comprobando && r.faltas.length > 0 && <ul className="flex list-disc flex-col gap-1.5 pl-5">{r.faltas.map((f) => <li key={f.cual}>{f.texto}</li>)}</ul>}
        <div className="mt-5 flex justify-end"><Boton tono="principal" onClick={() => setAbierto(false)}>{t('compras.entendido')}</Boton></div>
      </Dialogo>
    </>
  )
}

export const ViajeNuevo = (p: Omit<Props, 'id' | 'alCrear'>) => <Nuevo origen="desplazamiento" ruta={`/e/${p.empresaId}/compras/gastos/nuevo`} pintar={(alCrear) => <Viaje {...p} id={null} alCrear={alCrear} />} />
