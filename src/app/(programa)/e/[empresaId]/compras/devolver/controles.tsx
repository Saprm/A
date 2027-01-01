'use client'
import { HandCoins, Pencil, UserRoundPlus } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Confirmar } from '@/componentes/confirmar'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario } from '@/componentes/formulario'
import { Aviso, Boton, Campo } from '@/componentes/ui'
import type { TipoEmpleado } from '@/modulos/compras/tipos'
import { MEDIOS_COBRO } from '@/modulos/ventas/tipos'
import { t } from '@/textos'
import { CamposPersona } from '../gastos/persona'
import { anularDevolucion, devolverDinero, guardarPersona } from './acciones'

/** Sigue en pantalla cuando ya no se le debe nada, para poder decir que ha ido bien. */
export function Devolver({ empresaId, id, nombre, saldo, sugerido, hoy }: { empresaId: string; id: string; nombre: string; saldo: string; /** Vacío si no se le debe nada. */ sugerido: string; hoy: string }) {
  const [abierto, setAbierto] = useState(false), [hecho, setHecho] = useState('')
  return (
    <>
      {sugerido && <Dialogo titulo={t('devolver.botonDe', { persona: nombre })} abierto={abierto} alCambiar={(a) => { setAbierto(a); if (a) setHecho('') }} disparador={<Boton tono="principal" aria-label={t('devolver.botonDe', { persona: nombre })}><HandCoins size={17} aria-hidden />{t('devolver.boton')}</Boton>}>
        <Formulario accion={devolverDinero.bind(null, empresaId, id)} boton={t('devolver.guardar')} enviando={t('pagos.guardando')} alTerminar={(r) => { setAbierto(false); setHecho(r.mensaje ?? '') }}>
          {(r) => {
            const v = r.valores ?? { importe: sugerido, fecha: hoy, medio: 'banco' }, campo = (x: string) => ({ nombre: x, defaultValue: v[x], error: r.errores?.[x] })
            return <>
              <Campo {...campo('importe')} etiqueta={t('cobros.importe')} ayuda={t('devolver.ayudaImporte', { saldo })} inputMode="decimal" autoComplete="off" />
              <Campo {...campo('fecha')} etiqueta={t('cobros.fecha')} type="date" max={hoy} />
              <Campo {...campo('medio')} etiqueta={t('devolver.de')}>{MEDIOS_COBRO.map((m) => <option key={m} value={m}>{t(`medios.${m}`)}</option>)}</Campo>
            </>
          }}
        </Formulario>
      </Dialogo>}
      {hecho && <Aviso tono="correcto" className="basis-full">{hecho}</Aviso>}
    </>
  )
}

export function Persona({ empresaId, tipos, actual }: { empresaId: string; tipos: TipoEmpleado[]; actual?: { id: string; nombre: string; tipo: TipoEmpleado } }) {
  const [abierto, setAbierto] = useState(false), router = useRouter()
  return (
    <Dialogo titulo={t(actual ? 'devolver.cambiar' : 'devolver.nueva')} abierto={abierto} alCambiar={setAbierto} disparador={<Boton>{actual ? <Pencil size={16} aria-hidden /> : <UserRoundPlus size={16} aria-hidden />}{t(actual ? 'devolver.cambiar' : 'devolver.nueva')}</Boton>}>
      <Formulario accion={guardarPersona.bind(null, empresaId, actual?.id ?? null)} boton={t(actual ? 'comun.guardar' : 'devolver.crear')} alTerminar={() => { setAbierto(false); if (!actual) router.refresh() }}>{(r) => <CamposPersona r={r} tipos={tipos} inicial={actual} />}</Formulario>
    </Dialogo>
  )
}

export const AnularDevolucion = ({ empresaId, id, importe }: { empresaId: string; id: string; importe: string }) =>
  <Confirmar boton={t('devolver.anular')} etiqueta={t('devolver.anularDe', { importe })} titulo={t('devolver.anularTitulo', { importe })} texto={t('devolver.anularTexto')} confirmar={t('devolver.anular')} accion={() => anularDevolucion(empresaId, id)} />
