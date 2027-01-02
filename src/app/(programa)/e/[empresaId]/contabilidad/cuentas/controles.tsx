'use client'
import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Formulario } from '@/componentes/formulario'
import { AreaTexto, Boton, Campo } from '@/componentes/ui'
import { useValores } from '@/componentes/valores'
import type { CampoMemoria, Reparto } from '@/modulos/contabilidad/memoria'
import { aCentimos, aEuros, euros, leerNumero, paraEditar } from '@/modulos/dinero/calculo'
import { t, type ClaveTexto } from '@/textos'
import { memoria, reparto } from './acciones'

type Suyo = { empresaId: string; anio: number }

/** Los textos de un apartado. Los de ejemplo se ponen al pulsar, nunca solos: quien firma tiene que haberlos leído. */
export function Textos({ empresaId, anio, campos }: Suyo & { campos: { clave: CampoMemoria; valor: string; ejemplo: string | null }[] }) {
  const [v, setV] = useState<Record<string, string>>(Object.fromEntries(campos.map((x) => [x.clave, x.valor]))), [guardado, setGuardado] = useState(false)
  const poner = (x: Record<string, string>) => { setV((a) => ({ ...a, ...x })); setGuardado(false) }, vacios = campos.filter((x) => x.ejemplo && !v[x.clave]?.trim())
  return (
    <Formulario accion={memoria.bind(null, empresaId, anio)} boton={t('memoria.guardar')} alTerminar={() => setGuardado(true)}>{(r) => <>
      {vacios.length > 0 && <div className="flex flex-col items-start gap-2 rounded-xl bg-fondo px-4 py-3"><p className="text-sm text-suave">{t('memoria.ojo')}</p>{vacios.length > 1 && <Boton type="button" onClick={() => poner(Object.fromEntries(vacios.map((x) => [x.clave, x.ejemplo!])))}><Sparkles size={15} aria-hidden />{t('memoria.ponEjemplos', { n: vacios.length })}</Boton>}</div>}
      {campos.map(({ clave, ejemplo }) => {
        const comun = { nombre: clave, etiqueta: t(`memoria.c_${clave}` as ClaveTexto), error: r.errores?.[clave], value: v[clave] ?? '' }, ayuda = t(`memoria.a_${clave}` as ClaveTexto)
        if (['firma_lugar', 'firma_fecha', 'o_empleados'].includes(clave)) return <Campo key={clave} {...comun} className="sm:max-w-sm" ayuda={ayuda || undefined} type={clave === 'firma_fecha' ? 'date' : 'text'} inputMode={clave === 'o_empleados' ? 'decimal' : undefined} autoComplete="off" onChange={(e) => poner({ [clave]: e.target.value })} />
        return (
          <div key={clave} className="flex flex-col gap-1.5">
            <AreaTexto {...comun} rows={clave === 'firma_nombres' ? 2 : Math.min(8, Math.max(2, Math.ceil((v[clave]?.length ?? 0) / 75)))} onChange={(e) => poner({ [clave]: e.target.value })} />
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1"><p className="min-w-0 flex-1 basis-60 text-sm text-suave">{ayuda}</p>
              {ejemplo && !v[clave]?.trim() && <button type="button" aria-label={`${t('memoria.ponEjemplo')}: ${comun.etiqueta}`} onClick={() => poner({ [clave]: ejemplo })} className="flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-principal pulsable hover:bg-tinte"><Sparkles size={14} aria-hidden />{t('memoria.ponEjemplo')}</button>}</div>
          </div>
        )
      })}
      {guardado && <p role="status" className="text-sm font-medium text-correcto">{t('memoria.guardado')}</p>}
    </>}</Formulario>
  )
}

const cifra = (v: string | undefined) => { const n = leerNumero(v?.trim() || '0'); return n && n.decimalPlaces() <= 2 && n.abs().lt(1e12) ? aCentimos(n) : 0n }

export function AplicarResultado({ empresaId, anio, valor, resultado, minimo, perdidas }: Suyo & { valor: Reparto; resultado: bigint; minimo: bigint; perdidas: bigint }) {
  const de = (x: bigint) => (x ? paraEditar(aEuros(x), 2) : ''), { v, alCambiar } = useValores({ legal: de(valor.legal), perdidas: de(valor.perdidas), dividendos: de(valor.dividendos) })
  const queda = resultado - cifra(v.legal) - cifra(v.perdidas) - cifra(v.dividendos), campo = (k: string) => ({ nombre: k, inputMode: 'decimal' as const, autoComplete: 'off', defaultValue: v[k] })
  return (
    <div onChange={alCambiar}>
      <Formulario accion={reparto.bind(null, empresaId, anio)} boton={t('memoria.guardar')}>{(r) => <>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo {...campo('legal')} etiqueta={t('memoria.legal')} ayuda={t('memoria.legalAyuda', { importe: euros(minimo) })} error={r.errores?.legal} />
          {perdidas > 0n && <Campo {...campo('perdidas')} etiqueta={t('memoria.perdidas')} ayuda={t('memoria.perdidasAyuda', { importe: euros(perdidas) })} error={r.errores?.perdidas} />}
          <Campo {...campo('dividendos')} etiqueta={t('memoria.dividendos')} error={r.errores?.dividendos} />
        </div>
        <p aria-live="polite" className={queda < 0n ? 'font-medium text-error' : 'font-medium'}>{queda < 0n ? t('memoria.repartoDeMas', { importe: euros(resultado) }) : t('memoria.queda', { importe: euros(queda) })}</p>
      </>}</Formulario>
    </div>
  )
}
