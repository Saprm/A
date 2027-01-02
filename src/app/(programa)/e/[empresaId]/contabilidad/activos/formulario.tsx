'use client'
import { Formulario } from '@/componentes/formulario'
import { Campo, cx, estiloEntrada, Panel } from '@/componentes/ui'
import { useValores } from '@/componentes/valores'
import { amortizadoHasta, aPorcentaje, cuadroAmortizacion, mesesCompletos, pasaDelMaximo, primerMes } from '@/modulos/activos/calculo'
import { FICHAS, TIPOS_ACTIVO, type TipoActivo } from '@/modulos/activos/tipos'
import { aCentimos, D, euros, leerNumero, numero } from '@/modulos/dinero/calculo'
import { esFecha } from '@/modulos/dinero/fechas'
import { t } from '@/textos'
import { guardar } from './acciones'

const leer = (v?: string) => { const n = leerNumero(v || '0'); return n && n.gte(0) && n.decimalPlaces() <= 2 && n.lt(1e10) ? aCentimos(n) : 0n }

export function FormularioActivo({ empresaId, id, inicial, tabla, fijo }: { empresaId: string; id: string | null; inicial: Record<string, string>; tabla: 'lis' | 'irpf'; /** Ya hay amortizaciones: lo que costó y cuándo no se toca. */ fijo?: boolean }) {
  const { v, alCambiar } = useValores(inicial), terreno = v.tipo === 'terreno', [maximo, anios] = FICHAS[v.tipo as TipoActivo][tabla]
  const n = leerNumero(v.vida || ''), porcentaje = terreno || !n || n.lte(0) || (v.modo === 'anios' ? n.gt(200) || n.lt(1) : n.gt(100)) ? '0' : v.modo === 'porcentaje' ? n.toString() : aPorcentaje(new D(n))
  const plan = { valor: leer(v.valor), residual: leer(v.residual), porcentaje, inicio: esFecha(v.inicio ?? '') ? v.inicio! : '2000-01-01', previo: leer(v.previo), previoHasta: leer(v.previo) && esFecha(v.previoHasta ?? '') ? v.previoHasta! : null }
  const sale = plan.valor > plan.residual && Number(porcentaje) > 0 && esFecha(v.inicio ?? ''), cuadro = sale ? cuadroAmortizacion(plan) : [], [primero] = cuadro
  const anual = sale ? amortizadoHasta({ ...plan, inicio: '2001-01-01', previo: 0n, previoHasta: null }, '2001-12-31') : 0n, meses = primero ? mesesCompletos(primerMes(plan), `${primero.anio}-12-31`) : 0
  return (
    <div onChange={alCambiar} className="grid items-start gap-5 lg:grid-cols-3">
      <Panel className="lg:col-span-2">
        <Formulario accion={guardar.bind(null, empresaId, id)} boton={t(id ? 'comun.guardar' : 'activos.guardar')}>{(r) => {
          const e = r.errores ?? {}
          return <>
            <input type="hidden" name="compraId" value={v.compraId ?? ''} /><input type="hidden" name="cuenta" value={v.cuenta ?? ''} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo nombre="nombre" className="sm:col-span-2" etiqueta={t('activos.nombre')} placeholder={t('activos.nombreEjemplo')} autoComplete="off" defaultValue={v.nombre} error={e.nombre} />
              <Campo nombre="tipo" etiqueta={t('activos.tipo')} defaultValue={v.tipo} error={e.tipo}>{TIPOS_ACTIVO.map((x) => <option key={x} value={x}>{t(`tiposActivo.${x}`)}</option>)}</Campo>
              <Campo nombre="valor" etiqueta={t('activos.valor')} ayuda={t('activos.valorAyuda')} inputMode="decimal" autoComplete="off" readOnly={fijo} defaultValue={v.valor} error={e.valor} />
              <Campo nombre="fechaCompra" etiqueta={t('activos.fechaCompra')} type="date" readOnly={fijo} defaultValue={v.fechaCompra} error={e.fechaCompra} />
              <Campo nombre="inicio" etiqueta={t('activos.inicio')} ayuda={t('activos.inicioAyuda')} type="date" readOnly={fijo} defaultValue={v.inicio} error={e.inicio} />
              {!terreno && <div className="animate-aparecer sm:col-span-2"><label htmlFor="vida" className="mb-1.5 block font-medium">{t('activos.vida')}</label>
                <div className="flex gap-2"><input id="vida" name="vida" inputMode="decimal" autoComplete="off" defaultValue={v.vida} aria-invalid={e.vida ? true : undefined} aria-describedby="vida-ayuda" className={cx(estiloEntrada, 'w-28 text-right tabular-nums')} /><select name="modo" aria-label={t('activos.comoDura')} defaultValue={v.modo} className={cx(estiloEntrada, 'w-auto')}><option value="anios">{t('activos.anios')}</option><option value="porcentaje">{t('activos.porcentajeAnual')}</option></select></div>
                {e.vida && <p className="mt-1.5 animate-temblar text-sm font-medium text-error">{e.vida}</p>}
                <p id="vida-ayuda" className="mt-1.5 text-sm text-suave">{t('activos.fiscal', { pct: maximo, anios })}</p></div>}
            </div>
            {!terreno && <details open={!!(v.residual || v.previo || v.notas || e.residual || e.previo || e.previoHasta)} className="group"><summary className="inline-flex min-h-10 cursor-pointer items-center rounded-full px-3 font-medium text-principal pulsable hover:bg-tinte">{t('activos.masDatos')}</summary>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <Campo nombre="residual" className="sm:col-span-2" etiqueta={t('activos.residual')} ayuda={t('activos.residualAyuda')} opcional inputMode="decimal" autoComplete="off" defaultValue={v.residual} error={e.residual} />
                {(!fijo || leer(v.previo) > 0n) && <><Campo nombre="previo" etiqueta={t('activos.previo')} ayuda={t('activos.previoAyuda')} opcional readOnly={fijo} inputMode="decimal" autoComplete="off" defaultValue={v.previo} error={e.previo} />
                  {leer(v.previo) > 0n && <Campo nombre="previoHasta" className="animate-aparecer" etiqueta={t('activos.previoHasta')} type="date" readOnly={fijo} defaultValue={v.previoHasta} error={e.previoHasta} />}</>}
                <Campo nombre="notas" className="sm:col-span-2" etiqueta={t('activos.notas')} opcional autoComplete="off" defaultValue={v.notas} error={e.notas} />
              </div></details>}
          </>
        }}</Formulario>
      </Panel>
      <div className="flex min-w-0 flex-col gap-3" aria-live="polite">
        {terreno && <p className="animate-aparecer rounded-xl bg-tinte px-4 py-3">{t('activos.terreno')}</p>}
        {primero && <section className="animate-aparecer rounded-panel bg-principal p-5 text-sobre-principal"><p className="text-xl font-semibold tabular-nums">{t('activos.cadaAnio', { importe: euros(anual) })}</p>{meses < 12 && <p className="mt-1">{t('activos.primero', { importe: euros(primero.cuota), meses })}</p>}</section>}
        {primero && pasaDelMaximo(porcentaje, maximo) && <p role="note" className="animate-aparecer rounded-xl bg-aviso-fondo px-4 py-3 text-aviso">{t('activos.pasa', { pct: numero(porcentaje), maximo })}</p>}
        {primero && new D(porcentaje).lt(new D(aPorcentaje(new D(anios)))) && <p role="note" className="animate-aparecer rounded-xl bg-aviso-fondo px-4 py-3 text-aviso">{t('activos.corto')}</p>}
        {fijo && <p className="text-suave">{t('activos.soloAdelante')}</p>}
      </div>
    </div>
  )
}
