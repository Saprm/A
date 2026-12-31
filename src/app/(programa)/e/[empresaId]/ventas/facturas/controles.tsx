'use client'
import { Banknote, FilePenLine, Undo2 } from 'lucide-react'
import { useState, useTransition } from 'react'
import { Confirmar } from '@/componentes/confirmar'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario, type Resultado } from '@/componentes/formulario'
import { Aviso, Boton, Campo } from '@/componentes/ui'
import { MEDIOS_COBRO, MOTIVOS, MOTIVOS_DESCUENTO, type Motivo } from '@/modulos/ventas/tipos'
import { t } from '@/textos'
import { anular, cobrar, corregir, devolver, papelera } from './acciones'

export function RecuperarBorrador({ empresaId, id }: { empresaId: string; id: string }) {
  const [pendiente, empezar] = useTransition()
  return <Boton disabled={pendiente} onClick={() => empezar(() => papelera(empresaId, id, false))}>{t('comun.recuperar')}</Boton>
}

/** Sigue en pantalla cuando ya no queda nada por cobrar, para poder decir que ha ido bien. */
export function Cobrar({ empresaId, id, pendiente, sugerido, hoy, alReves }: { /** Devolver dinero en vez de cobrarlo. */ alReves?: boolean; empresaId: string; id: string; pendiente: string; /** Vacío si ya está cobrada. */ sugerido: string; hoy: string }) {
  const [abierto, setAbierto] = useState(false)
  const [hecho, setHecho] = useState('')
  const boton = t(alReves ? 'devoluciones.boton' : 'cobros.registrar')
  return (
    <>
      {sugerido && <Dialogo titulo={boton} abierto={abierto} alCambiar={(a) => { setAbierto(a); if (a) setHecho('') }} disparador={<Boton tono="principal">{alReves ? <Undo2 size={17} aria-hidden /> : <Banknote size={17} aria-hidden />}{boton}</Boton>}>
        <Formulario accion={(alReves ? devolver : cobrar).bind(null, empresaId, id)} boton={t(alReves ? 'devoluciones.guardar' : 'cobros.guardar')} enviando={t('cobros.guardando')} alTerminar={(r) => { setAbierto(false); setHecho(r.mensaje ?? '') }}>
          {(r) => {
            const v = r.valores ?? { importe: sugerido, fecha: hoy, medio: 'banco' }
            const campo = (nombre: string) => ({ nombre, defaultValue: v[nombre], error: r.errores?.[nombre] })
            return <>
              <Campo {...campo('importe')} etiqueta={t('cobros.importe')} ayuda={alReves ? t('devoluciones.importeAyuda', { importe: pendiente }) : t('cobros.importeAyuda', { pendiente })} inputMode="decimal" autoComplete="off" />
              <Campo {...campo('fecha')} etiqueta={t('cobros.fecha')} type="date" max={hoy} />
              <Campo {...campo('medio')} etiqueta={t(alReves ? 'devoluciones.medio' : 'cobros.medio')}>{MEDIOS_COBRO.map((m) => <option key={m} value={m}>{t(`medios.${m}`)}</option>)}</Campo>
            </>
          }}
        </Formulario>
      </Dialogo>}
      {hecho && <Aviso tono="correcto" className="basis-full">{hecho}</Aviso>}
    </>
  )
}

export function AnularCobro({ empresaId, id, importe, alReves }: { empresaId: string; id: string; importe: string; alReves?: boolean }) {
  return <Confirmar boton={t('cobros.anular')} etiqueta={t(alReves ? 'devoluciones.anular' : 'cobros.anularDe', { importe })} titulo={t(alReves ? 'devoluciones.anularTitulo' : 'cobros.anularTitulo', { importe })} texto={t(alReves ? 'devoluciones.anularTexto' : 'cobros.anularTexto')} confirmar={t('cobros.anular')} accion={() => anular(empresaId, id)} />
}

export function Corregir({ empresaId, id, codigo }: { empresaId: string; id: string; codigo: string }) {
  return (
    <Dialogo titulo={t('rectificar.titulo', { codigo })} descripcion={t('rectificar.texto')} disparador={<Boton><FilePenLine size={16} aria-hidden />{t('rectificar.boton')}</Boton>}>
      <Formulario accion={corregir.bind(null, empresaId, id)} boton={t('rectificar.preparar')} enviando={t('rectificar.preparando')}>{(r) => <Motivos r={r} />}</Formulario>
    </Dialogo>
  )
}

function Motivos({ r }: { r: Resultado }) {
  const [motivo, setMotivo] = useState((r.valores?.motivo as Motivo | undefined) ?? 'devolucion')
  return <>
    <fieldset><legend className="mb-2 font-medium">{t('rectificar.motivo')}</legend>
      <div className="flex flex-col gap-1.5">{MOTIVOS.map((m) => (
        <label key={m} className="flex cursor-pointer items-start gap-3 rounded-xl border border-linea px-3.5 py-2 pulsable has-checked:border-principal has-checked:bg-tinte has-focus-visible:outline-3 has-focus-visible:outline-principal">
          <input type="radio" name="motivo" value={m} checked={motivo === m} onChange={() => setMotivo(m)} className="mt-0.5 size-4.5 shrink-0 accent-principal" />
          <span className="min-w-0"><span className="block font-medium">{t(`motivos.${m}`)}</span>{motivo === m && <span className="block animate-aparecer text-sm text-suave">{t(`motivosAyuda.${m}`)}</span>}</span>
        </label>
      ))}</div></fieldset>
    {MOTIVOS_DESCUENTO.includes(motivo) && <Campo nombre="porcentaje" etiqueta={t('rectificar.porcentaje')} ayuda={t('rectificar.porcentajeAyuda')} inputMode="decimal" autoComplete="off" defaultValue={r.valores?.porcentaje} error={r.errores?.porcentaje} className="animate-aparecer" />}
  </>
}
