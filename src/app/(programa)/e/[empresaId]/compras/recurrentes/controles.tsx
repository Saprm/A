'use client'
import { Pause, Play, Repeat, Trash2 } from 'lucide-react'
import { useState, useTransition } from 'react'
import { Confirmar } from '@/componentes/confirmar'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario } from '@/componentes/formulario'
import { Girando } from '@/componentes/movimiento'
import { Aviso, Boton, Campo } from '@/componentes/ui'
import { CADENCIAS } from '@/modulos/compras/tipos'
import { t } from '@/textos'
import { repetir } from '../gastos/acciones'
import { pausar, quitar } from './acciones'

export function Pausa({ empresaId, id, pausado }: { empresaId: string; id: string; pausado: boolean }) {
  const [pendiente, empezar] = useTransition()
  return <Boton disabled={pendiente} onClick={() => empezar(async () => { await pausar(empresaId, id, !pausado) })}>{pendiente ? <Girando size={16} /> : pausado ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />}{t(pausado ? 'recurrentes.reanudar' : 'recurrentes.pausar')}</Boton>
}

export const Quitar = ({ empresaId, id, que }: { empresaId: string; id: string; que: string }) =>
  <Confirmar icono={<Trash2 size={16} aria-hidden />} boton={t('recurrentes.quitar')} etiqueta={t('recurrentes.quitarDe', { que })} titulo={t('recurrentes.quitarTitulo')} texto={t('recurrentes.quitarTexto')} confirmar={t('recurrentes.quitar')} accion={() => quitar(empresaId, id)} />

/** En la ficha de un gasto confirmado. */
export function Repetir({ empresaId, id, proxima, yaSeRepite }: { empresaId: string; id: string; proxima: string; yaSeRepite: boolean }) {
  const [abierto, setAbierto] = useState(false), [hecho, setHecho] = useState('')
  return (
    <>
      {!yaSeRepite && <Dialogo titulo={t('recurrentes.repetirTitulo')} descripcion={t('recurrentes.repetirTexto')} abierto={abierto} alCambiar={setAbierto} disparador={<Boton><Repeat size={16} aria-hidden />{t('recurrentes.repetir')}</Boton>}>
        <Formulario accion={repetir.bind(null, empresaId, id)} boton={t('recurrentes.repetir')} alTerminar={(r) => { setAbierto(false); setHecho(r.mensaje ?? '') }}>
          {(r) => {
            const v: Record<string, string> = r.valores ?? { cadaMeses: '1', proxima, hasta: '' }, campo = (x: string) => ({ nombre: x, defaultValue: v[x], error: r.errores?.[x] })
            return <>
              <Campo {...campo('cadaMeses')} etiqueta={t('recurrentes.cada')}>{CADENCIAS.map((x) => <option key={x} value={x}>{t(`recurrentes.cada${x}`)}</option>)}</Campo>
              <Campo {...campo('proxima')} etiqueta={t('recurrentes.proxima')} type="date" />
              <Campo {...campo('hasta')} etiqueta={t('recurrentes.hasta')} type="date" opcional />
            </>
          }}
        </Formulario>
      </Dialogo>}
      {hecho && <Aviso tono="correcto" className="basis-full">{hecho}</Aviso>}
    </>
  )
}
