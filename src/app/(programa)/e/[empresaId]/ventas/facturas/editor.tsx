'use client'
import { Check, CircleAlert, FileText, Plus, Trash2, Truck, UserRoundPlus, X } from 'lucide-react'
import Link from '@/componentes/enlace'
import { useRouter } from 'next/navigation'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { crearSinSalir } from '@/app/(programa)/e/[empresaId]/contactos/acciones'
import { Autocompletar } from '@/componentes/autocompletar'
import { CamposContacto } from '@/componentes/campos-contacto'
import { Confirmar } from '@/componentes/confirmar'
import { Dialogo } from '@/componentes/dialogo'
import { ElegirEtiquetas, PildorasEtiquetas } from '@/componentes/etiquetas'
import { Formulario } from '@/componentes/formulario'
import { Girando } from '@/componentes/movimiento'
import { alSalir } from '@/componentes/salida'
import { Aviso, Boton, cx, estiloBoton, estiloEntrada, Panel } from '@/componentes/ui'
import { D, euros, importe, leerNumero, numero, paraEditar } from '@/modulos/dinero/calculo'
import { calcular, importeLinea, repartirPortes, resumenDescuentos } from '@/modulos/ventas/calculo'
import type { EntradaBorrador } from '@/modulos/ventas/esquema'
import type { ZonaCliente } from '@/modulos/paises'
import { PERIODOS, RUTA_PREVIO } from '@/modulos/previos/tipos'
import { FORMAS_PAGO, TIPOS_DESCUENTO, TIPOS_LINEA, TIPOS_PRODUCTO, type ClaseSerie, type TipoDescuento, type TipoLinea, type TipoProducto } from '@/modulos/ventas/tipos'
import { t } from '@/textos'
import { filasDescuentos } from '@/modulos/ventas/textos'
import { guardarDocumento, mandarPapelera, terminar } from '../[clase]/acciones'
import { datosCliente, emitir, guardar, papelera, type ClienteElegido, type Guardado } from './acciones'

type Impuesto = { clave: string; clase: 'iva' | 'retencion'; nombre: string; porcentaje: string; recargo: string | null; /** Exportación, UE o inversión del sujeto pasivo. */ paraFuera: boolean; desde: string; hasta: string | null }
type Linea = EntradaBorrador['lineas'][number] & { k: number }
/** Lo que se edita vale para una factura y para los documentos de antes: a cada uno se le guarda lo suyo. */
export type EntradaEditor = Omit<EntradaBorrador, 'clase'> & { fechaLimite?: string | null; /** Solo en contratos. */ cadaMeses?: number | null; avisoDias?: number; /** Solo en pedidos y albaranes: dónde se entrega. */ direccionId?: string | null }
type Estado = Omit<EntradaEditor, 'lineas'> & { lineas: Linea[] }
type Cliente = { id: string; nombre: string; recargo: boolean; zona: ZonaCliente; /** Nombre de su tarifa. */ tarifa?: string | null; direcciones?: { id: string; nombre: string }[] }
type Props = {
  clase: ClaseSerie; /** Solo en una rectificativa: con qué fecha se buscan los tipos de IVA. */ fechaImpuestos?: string; empresaId: string; id: string | null; inicial: EntradaEditor; cliente: Cliente | null; series: { id: string; nombre: string; prefijo: string }[]; impuestos: Impuesto[]
  faltas: Guardado['faltas']; administra: boolean; /** Ya existe, en esta dirección. */ alCrear?: (direccion: string) => void
}

let clave = 0
const vacia = (): Linea => ({ k: ++clave, productoId: null, tipo: 'servicio', concepto: '', cantidad: '1', precio: '', descuento: '', iva: 'iva21' })
const etiqueta = 'mb-1.5 block font-medium'
const Error_ = ({ children }: { children?: string }) => (children ? <p className="mt-1 text-sm font-medium text-error">{children}</p> : null)

export function Editor({ clase, fechaImpuestos, empresaId, id: idInicial, inicial, cliente: clienteInicial, series, impuestos, faltas: faltasIniciales, administra, alCrear }: Props) {
  const router = useRouter()
  const [d, setD] = useState<Estado>(() => ({ ...inicial, lineas: inicial.lineas.length ? inicial.lineas.map((l) => ({ ...l, k: ++clave })) : [vacia()] }))
  const [textoCliente, setTextoCliente] = useState(clienteInicial?.nombre ?? '')
  const [cliente, setCliente] = useState(clienteInicial)
  const corrige = clase === 'rectificativa', tique = clase === 'simplificada'
  const previo = clase === 'factura' || corrige || tique ? null : clase, ruta = `/e/${empresaId}/ventas/${previo ? RUTA_PREVIO[previo] : 'facturas'}`
  const [creando, setCreando] = useState<string | null>(null)
  const [id, setId] = useState(idInicial)
  const [estado, setEstado] = useState<'guardado' | 'pendiente' | 'guardando' | 'revisar' | 'nuevo'>(idInicial ? 'guardado' : 'nuevo')
  const [r, setR] = useState<Pick<Guardado, 'faltas' | 'errores' | 'mensaje'>>({ faltas: faltasIniciales, errores: {} })
  const [emitiendo, empezar] = useTransition()
  const [abierto, setAbierto] = useState(false)
  const [portes, setPortes] = useState<string | null>(null)

  // ─── Guardado automático: de uno en uno, y siempre lo último escrito ───
  const ultimo = useRef(d), idActual = useRef(idInicial), hecho = useRef(d), cola = useRef<Promise<unknown>>(Promise.resolve()), espera = useRef<ReturnType<typeof setTimeout>>(undefined), tocado = useRef(false), saliendo = useRef(false)
  // Los datos del cliente elegido vienen del servidor: lo que se guarde mientras tanto los espera
  const eleccion = useRef(0), trayendoCliente = useRef<Promise<unknown>>(undefined)

  const enviar = useCallback((): Promise<Guardado | null> => {
    clearTimeout(espera.current)
    const turno = cola.current.then(async () => {
      if (trayendoCliente.current) { setEstado('guardando'); await trayendoCliente.current }
      clearTimeout(espera.current)
      const ahora = ultimo.current
      if (ahora === hecho.current && idActual.current) return null
      setEstado('guardando')
      // Una línea en blanco es solo un hueco para escribir: no se guarda
      const lineas = ahora.lineas.map(({ k: _, ...l }) => { void _; return l })
      const llenas = lineas.map((l, i) => [l, i] as const).filter(([l]) => l.concepto.trim() || l.precio.trim())
      let g: Guardado
      try {
        const datos = { ...ahora, lineas: llenas.map(([l]) => l) }
        g = previo ? await guardarDocumento(empresaId, idActual.current, { ...datos, clase: previo, fechaLimite: datos.fechaLimite ?? null, cadaMeses: datos.cadaMeses ?? null, avisoDias: datos.avisoDias ?? 30, direccionId: datos.direccionId ?? null }) : await guardar(empresaId, idActual.current, { ...datos, clase: tique ? 'simplificada' : 'factura' })
      } catch (e) {
        if (String((e as { digest?: unknown })?.digest).startsWith('NEXT_')) throw e
        g = { id: idActual.current, faltas: [], errores: {}, mensaje: t('comun.errorInesperado') }
      }
      const bien = !g.mensaje && !Object.keys(g.errores).length
      // Los errores vuelven con la posición entre las líneas llenas: se pasan a la posición en pantalla
      const errores = Object.fromEntries(Object.entries(g.errores).map(([k, v]) => { const m = k.match(/^lineas\.(\d+)\.(.+)$/); return [m ? `lineas.${llenas[Number(m[1])]?.[1]}.${m[2]}` : k, v] }))
      setR({ faltas: bien ? g.faltas : [], errores, mensaje: g.mensaje })
      if (bien) {
        hecho.current = ahora
        if (!idActual.current) {
          idActual.current = g.id
          setId(g.id)
          // Cambiar la dirección cancela la página que se esté abriendo: si ya se ha pulsado otra cosa, no se toca
          if (!saliendo.current) { alCrear?.(`${ruta}/${g.id}`); history.replaceState(null, '', `${ruta}/${g.id}`) }
        }
      }
      setEstado(!bien ? 'revisar' : ultimo.current === ahora && !trayendoCliente.current ? 'guardado' : 'pendiente')
      return { ...g, errores }
    })
    cola.current = turno.catch(() => {})
    return turno
  }, [empresaId, previo, ruta, tique, alCrear])

  const cambiar = useCallback((x: Partial<Estado>) => {
    const nuevo = { ...ultimo.current, ...x }
    ultimo.current = nuevo
    tocado.current = true
    setD(nuevo)
    setEstado('pendiente')
    clearTimeout(espera.current)
    espera.current = setTimeout(enviar, 900)
  }, [enviar])

  useEffect(() => {
    // Al salir de la pantalla se guarda lo que quede, y los listados se ponen al día
    const avisar = (e: BeforeUnloadEvent) => { if (tocado.current && ultimo.current !== hecho.current) { enviar(); e.preventDefault() } }
    const dejar = alSalir(() => { saliendo.current = true })
    saliendo.current = false
    addEventListener('beforeunload', avisar)
    return () => {
      saliendo.current = true
      dejar()
      removeEventListener('beforeunload', avisar)
      if (!tocado.current) return
      const pendiente = ultimo.current !== hecho.current || trayendoCliente.current ? enviar() : Promise.resolve()
      pendiente.catch(() => {}).finally(() => router.refresh())
    }
  }, [enviar, router])

  // ─── Importes al momento, con el mismo cálculo que usa el servidor ───
  const diaImpuestos = fechaImpuestos ?? d.fecha
  const vigentes = useMemo(() => impuestos.filter((x) => x.desde <= diaImpuestos && (!x.hasta || x.hasta >= diaImpuestos)), [impuestos, diaImpuestos])
  const ivas = vigentes.filter((x) => x.clase === 'iva'), retenciones = vigentes.filter((x) => x.clase === 'retencion')
  const pct = (c: string | null) => vigentes.find((x) => x.clave === c)?.porcentaje ?? '0'
  const cifra = (v: string) => leerNumero(v)?.toString() ?? '0'
  const calculo = calcular(d.lineas.map((l) => ({ ...l, cantidad: cifra(l.cantidad), precio: cifra(l.precio), descuento: cifra(l.descuento), ivaPct: pct(l.iva), recargoPct: vigentes.find((x) => x.clave === l.iva)?.recargo })),
    { descuento: cifra(d.descuento), preciosConIva: d.preciosConIva, retencionPct: tique ? '0' : pct(d.retencion), recargo: cliente?.recargo })
  const descuentos = resumenDescuentos(d.lineas.flatMap((l, i) => (l.tipo === 'suplido' ? [] : [{ cantidad: cifra(l.cantidad), precio: cifra(l.precio), descuento: cifra(l.descuento), tipoDescuento: l.tipoDescuento ?? 'comercial', importe: calculo.importes[i]! }])),
    { pct: cifra(d.descuento), tipo: d.tipoDescuento ?? 'comercial', importe: calculo.descuento })
  const grupos = calculo.grupos.filter((g) => g.base !== 0n || calculo.grupos.length === 1)
  const conContrato = clase === 'contrato', tipos: readonly TipoLinea[] = tique ? TIPOS_PRODUCTO : TIPOS_LINEA

  const linea = (i: number, x: Partial<Linea>) => cambiar({ lineas: ultimo.current.lineas.map((l, j) => (j === i ? { ...l, ...x } : l)) })
  const ponerCliente = (clienteId: string) => {
    const n = ++eleccion.current
    tocado.current = true
    setEstado('pendiente')
    const trayendo = (async () => {
      const k: ClienteElegido | null = await datosCliente(empresaId, clienteId)
      // Mientras llegaba se ha escrito otro
      if (n !== eleccion.current) return
      if (!k) return setTextoCliente('')
      setTextoCliente(k.nombre)
      setCliente(k)
      cambiar({ contactoId: k.id, formaPago: k.formaPago, plazos: [{ dias: k.dias, pct: '100' }], retencion: k.retencion, direccionId: null })
    })()
    // Si no llega, el campo se vacía: así se ve que hay que elegirlo otra vez
    const fin: Promise<unknown> = trayendo.catch(() => { if (n === eleccion.current) setTextoCliente('') }).finally(() => { if (trayendoCliente.current === fin) trayendoCliente.current = undefined })
    trayendoCliente.current = fin
  }
  const importePortes = portes === null ? null : leerNumero(portes)
  const ponerPortes = () => {
    if (!importePortes?.gt(0)) return
    const llenas = ultimo.current.lineas.filter((l) => l.concepto.trim() || l.precio.trim())
    const partes = repartirPortes(importePortes, llenas.map((l) => ({ iva: l.iva, tipo: l.tipo, importe: importeLinea({ cantidad: cifra(l.cantidad), precio: cifra(l.precio), descuento: cifra(l.descuento) }) })))
    cambiar({ lineas: [...llenas, ...partes.map((x) => ({ ...vacia(), tipo: x.tipo, iva: x.iva, concepto: t('ventas.portes'), precio: paraEditar(x.precio, 2) }))] })
    setPortes(null)
  }
  const err = (k: string) => r.errores[k]
  // Vender fuera con IVA español casi siempre es un descuido: se avisa mientras no haya ninguna línea con su IVA
  const zona = !corrige && !tique && cliente && cliente.zona !== 'espana' && !d.lineas.some((l) => vigentes.find((x) => x.clave === l.iva)?.paraFuera) ? cliente.zona : null

  const abrirEmitir = () => { setAbierto(true); if (ultimo.current !== hecho.current || !idActual.current || trayendoCliente.current) enviar() }
  const [errorEmitir, setErrorEmitir] = useState('')
  const hacerEmitir = () => empezar(async () => {
    setErrorEmitir('')
    const g = await enviar()
    if (g && (g.mensaje || Object.keys(g.errores).length || g.faltas.length)) return
    const x = await (previo ? terminar : emitir)(empresaId, idActual.current!)
    if (x?.mensaje) setErrorEmitir(x.mensaje)
  })
  const enlaceFalta: Partial<Record<Guardado['faltas'][number]['cual'], string>> = { clienteDatos: `/e/${empresaId}/contactos/${d.contactoId}`, ...(administra ? { empresaDatos: `/e/${empresaId}/ajustes/empresa` } : {}) }
  // Mientras se guarda aún no se sabe si falta algo: se puede confirmar ya, y lo que falte sale al terminar
  const comprobando = estado === 'pendiente' || estado === 'guardando', faltas = comprobando ? [] : r.faltas
  const puede = comprobando || (estado === 'guardado' && !faltas.length)

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Los botones no cambian de sitio al guardarse: en el móvil se tocaría el que no es */}
        <p role="status" className={cx('flex min-h-6 w-full items-center gap-2 text-sm sm:mr-auto sm:w-auto', estado === 'revisar' ? 'font-medium text-error' : 'text-suave')}>
          {estado === 'guardando' && <><Girando size={15} />{t('ventas.guardando')}</>}{estado === 'pendiente' && t('ventas.sinGuardar')}
          {estado === 'guardado' && <><Check size={15} className="animate-brotar text-correcto" aria-hidden />{t('ventas.guardado')}</>}{estado === 'revisar' && <><CircleAlert size={15} aria-hidden />{r.mensaje ?? t('ventas.revisar')}</>}
        </p>
        <Boton tono="principal" className="sm:order-1" onClick={abrirEmitir}>{t(previo ? `terminar.${previo}` : 'ventas.emitir')}</Boton>
        {id ? <a href={`${ruta}/${id}/pdf`} target="_blank" rel="noreferrer" className={cx(estiloBoton(), 'animate-aparecer')}><FileText size={16} aria-hidden />{t('ventas.verPdf')}</a>
          : <span aria-hidden className={cx(estiloBoton(), 'invisible')}><FileText size={16} />{t('ventas.verPdf')}</span>}
      </div>

      <Panel className="grid gap-4 sm:grid-cols-6">
        {corrige ? <div className="sm:col-span-3"><p className={etiqueta}>{t('ventas.cliente')}</p><p className="flex min-h-10 items-center">{textoCliente || t('ventas.sinIdentificar')}</p></div> : <div className="sm:col-span-3">
          <label htmlFor="cliente" className={etiqueta}>{t(tique ? 'ventas.clienteTique' : 'ventas.cliente')}</label>
          <div className="flex gap-2">
            <Autocompletar<{ id: string; nombre: string; nif: string | null }> id="cliente" className="min-w-0 flex-1" etiqueta={t('ventas.cliente')} placeholder={t('ventas.buscarCliente')} valor={textoCliente}
              url={(q) => `/e/${empresaId}/buscar?que=clientes&q=${encodeURIComponent(q)}`} pintar={(x) => ({ titulo: x.nombre, detalle: x.nif ?? undefined })}
              alEscribir={(v) => { eleccion.current++; setTextoCliente(v); setCliente(null); if (ultimo.current.contactoId) cambiar({ contactoId: null }) }} alElegir={(x) => { setTextoCliente(x.nombre); ponerCliente(x.id) }}
              crear={{ texto: t('ventas.crearCliente'), hacer: () => setCreando(d.contactoId ? '' : textoCliente) }} />
            <Boton aria-label={t('ventas.crearCliente')} title={t('ventas.crearCliente')} className="px-3" onClick={() => setCreando(d.contactoId ? '' : textoCliente)}><UserRoundPlus size={17} aria-hidden /></Boton>
          </div>
        </div>}
        <div className={series.length > 1 ? 'sm:col-span-2' : 'sm:col-span-3'}>
          <label htmlFor="fecha" className={etiqueta}>{t(conContrato ? 'contratos.primera' : 'ventas.fecha')}</label>
          <input id="fecha" type="date" value={d.fecha} onChange={(e) => e.target.value && cambiar({ fecha: e.target.value })} className={estiloEntrada} />
        </div>
        {series.length > 1 && <div><label htmlFor="serie" className={etiqueta}>{t('ventas.serie')}</label>
          <select id="serie" value={d.serieId} onChange={(e) => cambiar({ serieId: e.target.value })} className={estiloEntrada}>{series.map((s) => <option key={s.id} value={s.id}>{s.prefijo}</option>)}</select></div>}
        {conContrato && <>
          <div className="sm:col-span-2"><label htmlFor="cada" className={etiqueta}>{t('contratos.cada')}</label><select id="cada" value={d.cadaMeses ?? ''} onChange={(e) => cambiar({ cadaMeses: Number(e.target.value) || null })} className={estiloEntrada}><option value="">{t('contratos.elige')}</option>{PERIODOS.map((n) => <option key={n} value={n}>{t(`periodos.m${n}`)}</option>)}</select></div>
          <div className="sm:col-span-2"><label htmlFor="limite" className={etiqueta}>{t('contratos.fin')}<span className="font-normal text-suave"> ({t('comun.opcional')})</span></label><input id="limite" type="date" value={d.fechaLimite ?? ''} onChange={(e) => cambiar({ fechaLimite: e.target.value || null })} className={estiloEntrada} /></div>
          {d.fechaLimite && <div className="animate-aparecer sm:col-span-2"><label htmlFor="aviso" className={etiqueta}>{t('contratos.aviso')}</label><input id="aviso" inputMode="numeric" value={d.avisoDias ?? 30} aria-invalid={err('avisoDias') ? true : undefined} onChange={(e) => cambiar({ avisoDias: Number(e.target.value.replace(/\D/g, '').slice(0, 3)) })} className={estiloEntrada} /><Error_>{err('avisoDias')}</Error_></div>}
        </>}
        {cliente?.tarifa && !corrige && <p role="note" className="animate-aparecer rounded-xl bg-tinte px-4 py-3 text-sm sm:col-span-6">{t('tarifas.aviso', { nombre: cliente.tarifa })}</p>}
        {(zona || (cliente?.recargo && !corrige)) && <p role="note" className="animate-aparecer rounded-xl bg-tinte px-4 py-3 text-sm sm:col-span-6">{t(zona === 'ue' ? 'ventas.avisoUe' : zona === 'fuera' ? 'ventas.avisoFuera' : 'ventas.avisoRecargo')}</p>}
      </Panel>

      <Panel>
        <h2 className="mb-3 text-lg font-semibold">{t('ventas.lineas')}</h2>
        <div className="flex flex-col gap-3">
          {d.lineas.map((l, i) => {
            const campo = (k: 'cantidad' | 'precio' | 'descuento', ancho: string) => (
              <div className={ancho}><label htmlFor={`${k}-${l.k}`} className={cx('mb-1 block text-sm text-suave', i > 0 && 'lg:sr-only')}>{t(`ventas.${k}`)}</label>
                <input id={`${k}-${l.k}`} inputMode="decimal" autoComplete="off" disabled={k === 'descuento' && l.tipo === 'suplido'} value={l[k]} placeholder={k === 'descuento' ? '0' : undefined} aria-invalid={err(`lineas.${i}.${k}`) ? true : undefined} onChange={(e) => linea(i, { [k]: e.target.value })} className={cx(estiloEntrada, 'text-right tabular-nums')} /></div>
            )
            const fallos = ['concepto', 'cantidad', 'precio', 'descuento'].map((k) => err(`lineas.${i}.${k}`)).filter(Boolean)
            return (
              <div key={l.k} role="group" aria-label={t('ventas.linea', { n: i + 1 })} className="animate-aparecer border-b border-linea pb-3 last:border-0 last:pb-0">
                <div className="grid grid-cols-6 items-end gap-2 lg:grid-cols-[minmax(0,1fr)_7.5rem_5rem_6.5rem_4.5rem_9.5rem_6.5rem_2.5rem]">
                  <div className="col-span-6 lg:col-span-1"><span className={cx('mb-1 block text-sm text-suave', i > 0 && 'lg:sr-only')} aria-hidden>{t('ventas.concepto')}</span>
                    <Autocompletar<{ id: string; nombre: string; tipo: TipoProducto; precio: string; verPrecio: string; iva: string }> etiqueta={t('ventas.concepto')} placeholder={t('ventas.conceptoAyuda')} valor={l.concepto} url={(q) => `/e/${empresaId}/buscar?que=productos&q=${encodeURIComponent(q)}${d.contactoId ? `&contacto=${d.contactoId}` : ''}`}
                      pintar={(x) => ({ titulo: x.nombre, detalle: `${x.verPrecio} €` })} alEscribir={(concepto) => linea(i, { concepto })}
                      alElegir={(x) => {
                        // El catálogo guarda precios sin IVA
                        const precio = d.preciosConIva ? new D(x.precio).times(new D(pct(x.iva)).plus(100)).div(100).toDecimalPlaces(6) : x.precio
                        linea(i, { productoId: x.id, tipo: x.tipo, concepto: x.nombre, precio: paraEditar(precio, 2), iva: x.iva })
                      }} /></div>
                  <div className="col-span-3 lg:col-span-1"><label htmlFor={`tipo-${l.k}`} className={cx('mb-1 block text-sm text-suave', i > 0 && 'lg:sr-only')}>{t('ventas.tipoLinea')}</label>
                    <select id={`tipo-${l.k}`} value={l.tipo} onChange={(e) => linea(i, { tipo: e.target.value as TipoLinea, ...(e.target.value === 'suplido' ? { descuento: '' } : {}) })} className={cx(estiloEntrada, 'px-2')}>{tipos.map((x) => <option key={x} value={x}>{t(`tiposLinea.${x}`)}</option>)}</select></div>
                  {campo('cantidad', 'col-span-3 lg:col-span-1')}{campo('precio', 'col-span-2 lg:col-span-1')}{campo('descuento', 'col-span-2 lg:col-span-1')}
                  <div className="col-span-2 lg:col-span-1"><label htmlFor={`iva-${l.k}`} className={cx('mb-1 block text-sm text-suave', i > 0 && 'lg:sr-only')}>{t('ventas.iva')}</label>
                    <select id={`iva-${l.k}`} value={l.tipo === 'suplido' ? '' : l.iva} disabled={l.tipo === 'suplido'} onChange={(e) => linea(i, { iva: e.target.value })} className={cx(estiloEntrada, 'px-2')}>{l.tipo === 'suplido' && <option value="">{t('ventas.sinIvaCorto')}</option>}{ivas.map((x) => <option key={x.clave} value={x.clave}>{x.nombre}</option>)}</select></div>
                  <p className="col-span-5 flex min-h-10 items-center justify-end font-medium tabular-nums lg:col-span-1"><span className="sr-only">{t('ventas.importe')}: </span>{euros(calculo.importes[i]!)}</p>
                  <button type="button" aria-label={t('ventas.quitarLinea', { n: i + 1 })} onClick={() => cambiar({ lineas: d.lineas.length > 1 ? d.lineas.filter((x) => x.k !== l.k) : [vacia()] })} className="grid min-h-10 place-items-center rounded-full text-suave pulsable hover:bg-tinte hover:text-error"><Trash2 size={16} aria-hidden /></button>
                </div>
                {!previo && l.tipo !== 'suplido' && <div className="-mx-1 mt-1 flex flex-wrap items-center gap-2 empty:hidden"><PildorasEtiquetas reparto={l.reparto ?? []} /><ElegirEtiquetas valor={l.reparto ?? []} que={l.concepto || t('ventas.linea', { n: i + 1 })} alGuardar={(reparto) => linea(i, { reparto })} /></div>}
                {Number(cifra(l.descuento)) > 0 && <ElegirDescuento id={`descuento-tipo-${l.k}`} valor={l.tipoDescuento} alElegir={(tipoDescuento) => linea(i, { tipoDescuento })} className="mt-2 lg:justify-end lg:pr-12" />}
                {l.tipo === 'suplido' && <p className="mt-1.5 animate-aparecer text-sm text-suave">{t('ventas.suplidoAyuda')}</p>}
                {fallos.map((f) => <Error_ key={f}>{f}</Error_>)}
              </div>
            )
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <Boton onClick={() => { const otra = d.lineas.findLast((l) => l.tipo !== 'suplido'); cambiar({ lineas: [...d.lineas, { ...vacia(), iva: otra?.iva ?? 'iva21', tipo: otra?.tipo ?? 'servicio' }] }) }}><Plus size={16} aria-hidden />{t('ventas.anadirLinea')}</Boton>
          {!corrige && <Boton tono="discreto" onClick={() => setPortes('')}><Truck size={16} aria-hidden />{t('ventas.anadirPortes')}</Boton>}
        </div>
      </Panel>

      <div className="grid items-start gap-5 lg:grid-cols-5">
        <Panel className="lg:col-span-3">
          {!corrige && <h2 className="mb-3 text-lg font-semibold">{t('ventas.opciones')}</h2>}
          <div className="grid gap-4 sm:grid-cols-2">
            {!corrige && <>
            <div><label htmlFor="formaPago" className={etiqueta}>{t('ventas.formaPago')}</label><select id="formaPago" value={d.formaPago} onChange={(e) => cambiar({ formaPago: e.target.value as Estado['formaPago'] })} className={estiloEntrada}>{FORMAS_PAGO.map((x) => <option key={x} value={x}>{t(`formasPago.${x}`)}</option>)}</select></div>
            {!tique && <div><label htmlFor="retencion" className={etiqueta}>{t('ventas.retencion')}</label><select id="retencion" value={d.retencion ?? ''} onChange={(e) => cambiar({ retencion: e.target.value || null })} className={estiloEntrada}><option value="">{t('ventas.sinRetencion')}</option>{retenciones.map((x) => <option key={x.clave} value={x.clave}>{x.nombre}</option>)}</select></div>}
            <div><label htmlFor="descuento" className={etiqueta}>{t(previo ? 'previos.descuentoGlobal' : 'ventas.descuentoGlobal')}</label><input id="descuento" inputMode="decimal" autoComplete="off" value={d.descuento} placeholder="0" aria-invalid={err('descuento') ? true : undefined} onChange={(e) => cambiar({ descuento: e.target.value })} className={estiloEntrada} /><Error_>{err('descuento')}</Error_>
              {Number(cifra(d.descuento)) > 0 && <ElegirDescuento id="descuento-tipo" valor={d.tipoDescuento} alElegir={(tipoDescuento) => cambiar({ tipoDescuento })} className="mt-2" />}</div>
            {previo && previo !== 'albaran' && !conContrato && <div><label htmlFor="limite" className={etiqueta}>{t(previo === 'pedido' ? 'previos.entrega' : 'previos.valido')}<span className="font-normal text-suave"> ({t('comun.opcional')})</span></label><input id="limite" type="date" value={d.fechaLimite ?? ''} onChange={(e) => cambiar({ fechaLimite: e.target.value || null })} className={estiloEntrada} /></div>}
            {(previo === 'pedido' || previo === 'albaran') && !!cliente?.direcciones?.length && <div className="animate-aparecer"><label htmlFor="entrega" className={etiqueta}>{t('ficha.entrega')}</label><select id="entrega" value={d.direccionId ?? ''} onChange={(e) => cambiar({ direccionId: e.target.value || null })} className={estiloEntrada}><option value="">{t('ficha.entregaFiscal')}</option>{cliente.direcciones.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></div>}
            {!previo && <div><label htmlFor="operacion" className={etiqueta}>{t('ventas.fechaOperacion')}</label><input id="operacion" type="date" value={d.fechaOperacion ?? ''} onChange={(e) => cambiar({ fechaOperacion: e.target.value || null })} className={estiloEntrada} aria-describedby="operacion-ayuda" /><p id="operacion-ayuda" className="mt-1 text-sm text-suave">{t('ventas.fechaOperacionAyuda')}</p></div>}
            <label className="flex min-h-10 items-center gap-2.5 sm:col-span-2"><input type="checkbox" checked={d.preciosConIva} onChange={(e) => cambiar({ preciosConIva: e.target.checked })} className="size-5 accent-principal" />{t('ventas.preciosConIva')}</label>
            {!tique && <fieldset className="sm:col-span-2"><legend className="mb-1.5 font-medium">{t('ventas.vencimientos')}</legend>
              <div className="flex flex-col gap-2">{d.plazos.map((p, i) => (
                <div key={i} role="group" aria-label={t('ventas.plazo', { n: i + 1 })} className="flex items-end gap-2">
                  <label className="min-w-0 flex-1 text-sm text-suave">{t('ventas.plazoDias')}<input inputMode="numeric" value={Number.isNaN(p.dias) ? '' : p.dias} aria-invalid={err(`plazos.${i}.dias`) ? true : undefined} onChange={(e) => cambiar({ plazos: d.plazos.map((x, j) => (j === i ? { ...x, dias: Number(e.target.value.replace(/\D/g, '').slice(0, 4)) } : x)) })} className={cx(estiloEntrada, 'mt-1')} /></label>
                  {d.plazos.length > 1 && <>
                    <label className="min-w-0 flex-1 text-sm text-suave">{t('ventas.plazoPct')}<input inputMode="decimal" value={p.pct} onChange={(e) => cambiar({ plazos: d.plazos.map((x, j) => (j === i ? { ...x, pct: e.target.value } : x)) })} className={cx(estiloEntrada, 'mt-1')} /></label>
                    <button type="button" aria-label={t('ventas.quitarPlazo', { n: i + 1 })} onClick={() => { const q = d.plazos.filter((_, j) => j !== i); cambiar({ plazos: q.length === 1 ? [{ ...q[0]!, pct: '100' }] : q }) }} className="grid size-10 place-items-center rounded-full text-suave pulsable hover:bg-tinte hover:text-error"><X size={16} aria-hidden /></button>
                  </>}
                </div>
              ))}</div>
              <Error_>{err('plazos') ?? d.plazos.map((_, i) => err(`plazos.${i}.dias`) ?? err(`plazos.${i}.pct`)).find(Boolean)}</Error_>
              {d.plazos.length < 12 && <Boton tono="discreto" className="mt-1 px-3" onClick={() => {
                const libre = d.plazos.reduce((s, p) => s.minus(leerNumero(p.pct) ?? 0), new D(100)), ultimoPlazo = d.plazos.at(-1)!
                // Añadir uno al único que hay lo parte por la mitad
                cambiar({ plazos: d.plazos.length === 1 ? [{ ...ultimoPlazo, pct: '50' }, { dias: ultimoPlazo.dias + 30, pct: '50' }] : [...d.plazos, { dias: ultimoPlazo.dias + 30, pct: libre.gt(0) ? paraEditar(libre) : '0' }] })
              }}><Plus size={15} aria-hidden />{t('ventas.anadirPlazo')}</Boton>}
            </fieldset>}
            </>}
            <div className="sm:col-span-2"><label htmlFor="notas-factura" className={etiqueta}>{t('ventas.notas')}</label><textarea id="notas-factura" rows={2} value={d.notas} onChange={(e) => cambiar({ notas: e.target.value })} className={estiloEntrada} aria-describedby="notas-ayuda" /><p id="notas-ayuda" className="mt-1 text-sm text-suave">{t('ventas.notasAyuda')}</p><Error_>{err('notas')}</Error_></div>
          </div>
        </Panel>
        <div className="flex flex-col gap-4 lg:sticky lg:top-5 lg:col-span-2">
          <Panel>
            <dl className="flex flex-col gap-1.5 tabular-nums">
              {filasDescuentos(descuentos).map(([k, v]) => <Suma key={k} k={k} v={v} />)}
              {grupos.map((g) => { const n = ivas.find((x) => x.clave === g.iva)?.nombre ?? ''; return <Fragment key={`${g.iva}-${g.recargoPct}`}><Suma k={grupos.length > 1 ? t('ventas.baseDe', { iva: n }) : t('ventas.base')} v={g.base} />{(g.cuota !== 0n || Number(g.pct) > 0) && <Suma k={n} v={g.cuota} />}{g.recargo !== 0n && <Suma k={t('ventas.recargo', { pct: numero(g.recargoPct) })} v={g.recargo} />}</Fragment> })}
              {calculo.cuotaRetencion !== 0n && <Suma k={t('ventas.retencionDe', { pct: numero(pct(d.retencion)) })} v={-calculo.cuotaRetencion} />}
              {calculo.suplidos !== 0n && <Suma k={t('ventas.suplidos')} v={calculo.suplidos} />}
            </dl>
          </Panel>
          <div className="flex items-baseline justify-between gap-4 rounded-panel bg-principal p-5 text-sobre-principal"><span className="text-lg">{t(corrige ? 'ventas.totalCorregido' : conContrato ? 'contratos.cadaFactura' : 'ventas.totalPagar')}</span><output aria-live="polite" className="text-2xl font-semibold tracking-tight tabular-nums">{euros(calculo.total)}</output></div>
        </div>
      </div>
      {id && <div><Confirmar boton={t('comun.eliminar')} titulo={t('ventas.eliminarTitulo')} texto={t(previo ? 'previos.eliminarTexto' : 'ventas.eliminarTexto')} confirmar={t('comun.eliminar')} accion={async () => { clearTimeout(espera.current); await cola.current; hecho.current = ultimo.current; await (previo ? mandarPapelera : papelera)(empresaId, id, true); return {} }} /></div>}

      <Dialogo titulo={t(previo ? `terminarTitulo.${previo}` : corrige ? 'rectificar.emitirTitulo' : tique ? 'ventas.emitirTituloTique' : 'ventas.emitirTitulo')} descripcion={t(previo ? `terminarTexto.${previo}` : 'ventas.emitirTexto')} abierto={abierto} alCambiar={(a) => { setAbierto(a); setErrorEmitir('') }}>
        {faltas.length > 0 && <div className="mb-4 rounded-xl bg-aviso-fondo p-4"><p className="font-semibold text-aviso">{t(previo ? 'previos.faltaTitulo' : 'ventas.faltaTitulo')}</p>
          <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-5">{faltas.map((f) => <li key={f.cual}>{f.texto} {enlaceFalta[f.cual] && <Link href={enlaceFalta[f.cual]!} className="font-semibold text-principal underline">{t('faltas.completar')}</Link>}</li>)}</ul></div>}
        {estado === 'revisar' && <Aviso tono="error" className="mb-4">{r.mensaje ?? t('ventas.revisar')}</Aviso>}
        {errorEmitir && <Aviso tono="error" className="mb-4">{errorEmitir}</Aviso>}
        {puede && <p className="mb-4 flex items-baseline justify-between gap-4 rounded-xl bg-tinte px-4 py-3"><span className="min-w-0 truncate">{textoCliente || t('ventas.sinIdentificar')}</span><strong className="text-lg tabular-nums">{importe(calculo.total)} €</strong></p>}
        <div className="flex flex-wrap justify-end gap-3"><Boton onClick={() => setAbierto(false)}>{t('comun.cancelar')}</Boton>
          <Boton tono="principal" disabled={!puede || emitiendo} onClick={hacerEmitir}>{emitiendo && <Girando />}{t(emitiendo ? (previo ? 'ventas.guardando' : 'ventas.emitiendo') : previo ? `terminar.${previo}` : corrige ? 'rectificar.emitirBoton' : tique ? 'ventas.emitirBotonTique' : 'ventas.emitirBoton')}</Boton></div>
      </Dialogo>

      <Dialogo titulo={t('ventas.anadirPortes')} descripcion={t('ventas.portesTexto')} abierto={portes !== null} alCambiar={(a) => { if (!a) setPortes(null) }}>
        <form onSubmit={(e) => { e.preventDefault(); ponerPortes() }}>
          <label htmlFor="portes" className={etiqueta}>{t(d.preciosConIva ? 'ventas.portesConIva' : 'ventas.portesImporte')}</label>
          <input id="portes" autoFocus inputMode="decimal" autoComplete="off" value={portes ?? ''} onChange={(e) => setPortes(e.target.value)} className={estiloEntrada} />
          <div className="mt-5 flex flex-wrap justify-end gap-3"><Boton onClick={() => setPortes(null)}>{t('comun.cancelar')}</Boton><Boton type="submit" tono="principal" disabled={!importePortes?.gt(0)}>{t('ventas.ponerPortes')}</Boton></div>
        </form>
      </Dialogo>

      <Dialogo titulo={t('contactos.nuevo')} abierto={creando !== null} alCambiar={(a) => { if (!a) setCreando(null) }}>
        <Formulario accion={crearSinSalir.bind(null, empresaId)} boton={t('contactos.crear')} enviando={t('contactos.creando')} alTerminar={(x) => { setCreando(null); ponerCliente(x.creado!.id) }}>
          {(x) => <CamposContacto r={x} breve inicial={{ razonSocial: creando ?? '', tipo: 'empresa' }} />}
        </Formulario>
      </Dialogo>
    </>
  )
}

const ElegirDescuento = ({ id, valor, alElegir, className }: { id: string; valor?: TipoDescuento | null; alElegir: (x: TipoDescuento) => void; className: string }) => (
  <div className={cx('flex animate-aparecer flex-wrap items-center gap-x-3 gap-y-1', className)}><label htmlFor={id} className="text-sm text-suave">{t('ventas.tipoDescuento')}</label>
    <select id={id} value={valor ?? 'comercial'} onChange={(e) => alElegir(e.target.value as TipoDescuento)} className={cx(estiloEntrada, 'w-auto min-w-0 px-2')}>{TIPOS_DESCUENTO.map((x) => <option key={x} value={x}>{t(`descuentos.${x}`)}</option>)}</select></div>
)

const Suma = ({ k, v }: { k: string; v: bigint }) => <div className="flex justify-between gap-4"><dt className="text-suave">{k}</dt><dd>{euros(v)}</dd></div>
