'use client'
import { Formulario } from '@/componentes/formulario'
import { Campo, Panel } from '@/componentes/ui'
import { useValores } from '@/componentes/valores'
import { aCentimos, aEuros, euros, leerNumero, paraEditar, sumar } from '@/modulos/dinero/calculo'
import { esFecha, sumarMeses } from '@/modulos/dinero/fechas'
import { cuadroPrestamo } from '@/modulos/prestamos/calculo'
import { CADA, CLASES_PRESTAMO } from '@/modulos/prestamos/tipos'
import { t } from '@/textos'
import { crear } from './acciones'

const leer = (v?: string) => { const n = leerNumero(v || '0'); return n && n.gte(0) && n.decimalPlaces() <= 2 && n.lt(1e10) ? aCentimos(n) : 0n }

export function FormularioPrestamo({ empresaId, hoy, cuentas }: { empresaId: string; hoy: string; /** Deudas de los saldos iniciales que aún no son de ningún préstamo. */ cuentas: { codigo: string; nombre: string; saldo: bigint }[] }) {
  const { v, setV, alCambiar } = useValores({ clase: 'prestamo', fecha: hoy, primera: sumarMeses(hoy, 1), cada: '1' }), poliza = v.clase === 'poliza', esta = v.yaEstaba === 'on'
  const n = Number(v.cuotas), carencia = Number(v.carencia || 0), tipo = leerNumero(v.tipoInteres || ''), sale = !poliza && leer(v.importe) > 0n && Number.isInteger(n) && n > 0 && n <= 600 && tipo?.gte(0) && tipo.lte(50) && esFecha(v.primera ?? '') && Number.isInteger(carencia) && carencia >= 0 && carencia < n
  const cuadro = sale ? cuadroPrestamo({ pendiente: leer(v.importe), tipo: tipo!.toString(), cuotas: n, primera: v.primera!, cada: Number(v.cada), carencia }) : [], normal = cuadro[carencia]
  const deudas = (corta: boolean) => cuentas.filter((x) => poliza || corta === x.codigo.startsWith('5'))
  return (
    <div className="grid items-start gap-5 lg:grid-cols-3" onChange={(e) => {
      alCambiar(e); const x = e.target as HTMLInputElement
      // Lo que se debe ya está en los saldos iniciales: se suma lo de las dos cuentas
      if (x.name === 'cuentaCorto' || x.name === 'cuentaLargo') { const s = sumar([...new Set([x.value, x.name === 'cuentaCorto' ? v.cuentaLargo : v.cuentaCorto])].map((c) => cuentas.find((y) => y.codigo === c)?.saldo ?? 0n)); if (s && !poliza) setV((a) => ({ ...a, importe: paraEditar(aEuros(s), 2), [x.name]: x.value, vez: String(Number(a.vez ?? 0) + 1) })) }
    }}>
      <Panel className="lg:col-span-2">
        <Formulario accion={crear.bind(null, empresaId)} boton={t('prestamos.crear')}>{(r) => {
          const e = r.errores ?? {}, campo = (nombre: string, etiqueta: Parameters<typeof t>[0], otro: Partial<Parameters<typeof Campo>[0]> = {}) => <Campo nombre={nombre} etiqueta={t(etiqueta)} autoComplete="off" defaultValue={v[nombre]} error={e[nombre]} {...otro} />
          return <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo nombre="clase" etiqueta={t('prestamos.clase')} defaultValue={v.clase} ayuda={poliza ? t('prestamos.polizaAyuda') : undefined}>{CLASES_PRESTAMO.map((x) => <option key={x} value={x}>{t(`clasesPrestamo.${x}`)}</option>)}</Campo>
              {campo('nombre', 'prestamos.nombre', { placeholder: t('prestamos.nombreEjemplo') })}
              <div className="sm:col-span-2"><label className="flex min-h-10 items-center gap-2.5 font-medium"><input type="checkbox" name="yaEstaba" defaultChecked={esta} className="size-5 shrink-0 accent-principal" />{t('prestamos.yaEstaba')}</label>{esta && <p className="animate-aparecer text-sm text-suave">{t('prestamos.yaEstabaAyuda')}</p>}</div>
              {esta && (poliza ? [['cuentaCorto', 'prestamos.cuentaPolizaCampo', true]] as const : [['cuentaLargo', 'prestamos.cuentaLargoCampo', false], ['cuentaCorto', 'prestamos.cuentaCortoCampo', true]] as const).map(([nombre, etiqueta, corta]) => (
                <Campo key={nombre} className="animate-aparecer" nombre={nombre} etiqueta={t(etiqueta)} defaultValue={v[nombre] ?? ''} error={e[nombre]}><option value="">{t('prestamos.abrirNueva')}</option>{deudas(corta).map((x) => <option key={x.codigo} value={x.codigo}>{x.codigo} {x.nombre} ({euros(x.saldo)})</option>)}</Campo>))}
              <div key={v.vez} className="contents">{campo('importe', poliza ? 'prestamos.limite' : esta ? 'prestamos.importeQueda' : 'prestamos.importe', { inputMode: 'decimal' })}</div>
              {campo('fecha', poliza ? 'prestamos.fechaPoliza' : esta ? 'prestamos.fechaQueda' : 'prestamos.fecha', { type: 'date' })}
              {campo('tipoInteres', 'prestamos.tipoInteres', { inputMode: 'decimal', ayuda: t('prestamos.tipoAyuda') })}
              {poliza ? campo('vence', 'prestamos.vence', { type: 'date', className: 'animate-aparecer' }) : <>
                {campo('cuotas', esta ? 'prestamos.cuotasQuedan' : 'prestamos.cuotas', { inputMode: 'numeric' })}
                {campo('primera', esta ? 'prestamos.primeraQueda' : 'prestamos.primera', { type: 'date' })}
                <Campo nombre="cada" etiqueta={t('prestamos.cada')} defaultValue={v.cada} error={e.cada}>{CADA.map((x) => <option key={x} value={x}>{t(`cadaCuanto.m${x}`)}</option>)}</Campo></>}
            </div>
            {(!esta || !poliza) && <details open={!!(v.comision || v.carencia || e.comision || e.carencia)}><summary className="inline-flex min-h-10 cursor-pointer items-center rounded-full px-3 font-medium text-principal pulsable hover:bg-tinte">{t('prestamos.masDatos')}</summary>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">{!esta && campo('comision', 'prestamos.comision', { inputMode: 'decimal', opcional: true, ayuda: t('prestamos.comisionAyuda') })}{!poliza && campo('carencia', 'prestamos.carencia', { inputMode: 'numeric', opcional: true, ayuda: t('prestamos.carenciaAyuda') })}</div></details>}
          </>
        }}</Formulario>
      </Panel>
      <div className="flex flex-col gap-3" aria-live="polite">{normal && <section className="animate-aparecer rounded-panel bg-principal p-5 text-lg font-semibold text-sobre-principal tabular-nums">{t('prestamos.saldria', { cuota: euros(normal.capital + normal.interes), intereses: euros(sumar(cuadro.map((x) => x.interes))) })}</section>}</div>
    </div>
  )
}
