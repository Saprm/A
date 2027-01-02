'use client'
import { ClipboardPaste, FileUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Dialogo } from '@/componentes/dialogo'
import { Boton, cx, estiloBoton, estiloEntrada } from '@/componentes/ui'
import { leerSaldos } from '@/modulos/contabilidad/pegar'
import type { ApuntePlantilla, CuentaOpcion } from '@/modulos/contabilidad/tipos'
import { aEuros, euros, paraEditar, sumar } from '@/modulos/dinero/calculo'
import { t } from '@/textos'
import { EditorAsiento } from '../asientos/editor'
import { guardar, guardarYPasar } from './acciones'

const cifra = (x: bigint) => (x ? paraEditar(aEuros(x), 2) : '')
/** Los programas antiguos guardan los CSV en otra codificación: sin esto las tildes salen mal. */
async function leerArchivo(a: File) {
  const datos = await a.arrayBuffer()
  try { return new TextDecoder('utf-8', { fatal: true }).decode(datos) } catch { return new TextDecoder('windows-1252').decode(datos) }
}

export function Saldos({ pasar, empresaId, hecha, fecha, apuntes, cuentas, longitud, oficiales }: { /** Además, deja atrás la contabilidad simplificada. */ pasar?: boolean; empresaId: string; hecha: string | null; fecha: string; apuntes: ApuntePlantilla[]; cuentas: CuentaOpcion[]; longitud: number; oficiales: string[] }) {
  const [abierto, setAbierto] = useState(false), [texto, setTexto] = useState(''), [puesto, setPuesto] = useState<{ vez: number; apuntes: ApuntePlantilla[]; nuevas: CuentaOpcion[] }>({ vez: 0, apuntes, nuevas: [] })
  const conocidas = useMemo(() => new Set(cuentas.map((x) => x.codigo)), [cuentas]), suyas = useMemo(() => new Set(oficiales), [oficiales])
  const r = useMemo(() => leerSaldos(texto, longitud, suyas), [texto, longitud, suyas]), debe = sumar(r.filas.map((x) => x.debe)), haber = sumar(r.filas.map((x) => x.haber)), dif = debe - haber, nuevas = r.filas.filter((x) => !conocidas.has(x.cuenta))
  const usar = () => {
    setPuesto({ vez: puesto.vez + 1, apuntes: r.filas.map((x) => ({ cuenta: x.cuenta, debe: cifra(x.debe), haber: cifra(x.haber) })), nuevas: nuevas.map((x) => ({ codigo: x.cuenta, nombre: x.nombre || x.cuenta, raiz: x.cuenta.slice(0, 3), usos: 0 })) })
    setAbierto(false)
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><Dialogo titulo={t('saldos.pegarTitulo')} descripcion={t('saldos.pegarTexto')} abierto={abierto} alCambiar={setAbierto} disparador={<Boton><ClipboardPaste size={16} aria-hidden />{t('saldos.pegar')}</Boton>}>
        <textarea aria-label={t('saldos.pegarCampo')} rows={7} spellCheck={false} value={texto} placeholder={t('saldos.pegarEjemplo')} onChange={(e) => setTexto(e.target.value)} className={cx(estiloEntrada, 'text-sm whitespace-pre tabular-nums')} />
        <label className={cx(estiloBoton(), 'mt-3 cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-principal')}><FileUp size={16} aria-hidden />{t('saldos.archivo')}<input type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only" onChange={async (e) => { const a = e.target.files?.[0]; e.target.value = ''; if (a && a.size < 5e6) setTexto(await leerArchivo(a)) }} /></label>
        <div role="status" className="mt-4 flex flex-col gap-2">{texto.trim() && (!r.filas.length ? <p className="font-medium text-aviso">{t('saldos.nada')}</p> : <>
          <p className="font-medium">{t('saldos.leidas', { n: r.filas.length, debe: euros(debe), haber: euros(haber) })}</p>
          {dif !== 0n && <p className="text-aviso">{t('saldos.noCuadra', { importe: euros(dif < 0n ? -dif : dif) })}</p>}
          {nuevas.length > 0 && <p className="text-suave">{t('saldos.nuevas', { n: nuevas.length })}</p>}</>)}
          {r.malas.length > 0 && <div className="rounded-xl bg-aviso-fondo p-3 text-sm"><p className="font-medium text-aviso">{t('saldos.malas')}</p><ul className="mt-1 max-h-28 overflow-y-auto">{r.malas.slice(0, 30).map((x, i) => <li key={i} className="break-words">{x}</li>)}</ul></div>}</div>
        <div className="mt-5 flex flex-wrap justify-end gap-3"><Boton onClick={() => setAbierto(false)}>{t('comun.cancelar')}</Boton><Boton tono="principal" disabled={!r.filas.length} onClick={usar}>{t('saldos.usar')}</Boton></div>
      </Dialogo><p className="min-w-0 flex-1 basis-60 text-sm text-suave">{t('saldos.pista')}</p></div>
      <EditorAsiento key={puesto.vez} empresaId={empresaId} id={hecha} cuentas={[...cuentas, ...puesto.nuevas]} plantillas={[]} inicial={{ fecha, concepto: t('saldos.concepto'), apuntes: puesto.apuntes }} saldos={(pasar ? guardarYPasar : guardar).bind(null, empresaId, Object.fromEntries(puesto.nuevas.map((x) => [x.codigo, x.nombre])))} />
    </>
  )
}
