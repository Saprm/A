'use client'
import { Banknote } from 'lucide-react'
import { useState, useTransition } from 'react'
import { Confirmar } from '@/componentes/confirmar'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario } from '@/componentes/formulario'
import { Aviso, Boton, Campo } from '@/componentes/ui'
import { MEDIOS_COBRO } from '@/modulos/ventas/tipos'
import { t } from '@/textos'
import { anular, cobrar, papelera } from './acciones'

export function RecuperarBorrador({ empresaId, id }: { empresaId: string; id: string }) {
  const [pendiente, empezar] = useTransition()
  return <Boton disabled={pendiente} onClick={() => empezar(() => papelera(empresaId, id, false))}>{t('comun.recuperar')}</Boton>
}

/** Sigue en pantalla cuando ya no queda nada por cobrar, para poder decir que ha ido bien. */
export function Cobrar({ empresaId, id, pendiente, sugerido, hoy }: { empresaId: string; id: string; pendiente: string; /** Vacío si ya está cobrada. */ sugerido: string; hoy: string }) {
  const [abierto, setAbierto] = useState(false)
  const [hecho, setHecho] = useState('')
  return (
    <>
      {sugerido && <Dialogo titulo={t('cobros.registrar')} abierto={abierto} alCambiar={(a) => { setAbierto(a); if (a) setHecho('') }} disparador={<Boton tono="principal"><Banknote size={17} aria-hidden />{t('cobros.registrar')}</Boton>}>
        <Formulario accion={cobrar.bind(null, empresaId, id)} boton={t('cobros.guardar')} enviando={t('cobros.guardando')} alTerminar={(r) => { setAbierto(false); setHecho(r.mensaje ?? '') }}>
          {(r) => {
            const v = r.valores ?? { importe: sugerido, fecha: hoy, medio: 'banco' }
            const campo = (nombre: string) => ({ nombre, defaultValue: v[nombre], error: r.errores?.[nombre] })
            return <>
              <Campo {...campo('importe')} etiqueta={t('cobros.importe')} ayuda={t('cobros.importeAyuda', { pendiente })} inputMode="decimal" autoComplete="off" />
              <Campo {...campo('fecha')} etiqueta={t('cobros.fecha')} type="date" max={hoy} />
              <Campo {...campo('medio')} etiqueta={t('cobros.medio')}>{MEDIOS_COBRO.map((m) => <option key={m} value={m}>{t(`medios.${m}`)}</option>)}</Campo>
            </>
          }}
        </Formulario>
      </Dialogo>}
      {hecho && <Aviso tono="correcto" className="basis-full">{hecho}</Aviso>}
    </>
  )
}

export function AnularCobro({ empresaId, id, importe }: { empresaId: string; id: string; importe: string }) {
  return <Confirmar boton={t('cobros.anular')} etiqueta={t('cobros.anularDe', { importe })} titulo={t('cobros.anularTitulo', { importe })} texto={t('cobros.anularTexto')} confirmar={t('cobros.anular')} accion={() => anular(empresaId, id)} />
}
