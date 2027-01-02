'use client'
import { Banknote, Undo2 } from 'lucide-react'
import { useState, useTransition } from 'react'
import { Confirmar } from '@/componentes/confirmar'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario } from '@/componentes/formulario'
import { Aviso, Boton, Campo } from '@/componentes/ui'
import { t } from '@/textos'
import { anular, pagar, papelera, reabrir } from './acciones'
import type { TarjetaPago } from './persona'

export function RecuperarGasto({ empresaId, id }: { empresaId: string; id: string }) {
  const [pendiente, empezar] = useTransition()
  return <Boton disabled={pendiente} onClick={() => empezar(() => papelera(empresaId, id, false))}>{t('comun.recuperar')}</Boton>
}

/** Sigue en pantalla cuando ya no queda nada por pagar, para poder decir que ha ido bien. */
export function Pagar({ empresaId, id, pendiente, sugerido, hoy, abono, tarjetas }: { tarjetas: TarjetaPago[]; /** El dinero viene del proveedor. */ abono: boolean; empresaId: string; id: string; pendiente: string; /** Vacío si ya está pagado. */ sugerido: string; hoy: string }) {
  const [abierto, setAbierto] = useState(false), [hecho, setHecho] = useState('')
  const boton = t(abono ? 'pagos.recibir' : 'pagos.registrar')
  return (
    <>
      {sugerido && <Dialogo titulo={boton} abierto={abierto} alCambiar={(a) => { setAbierto(a); if (a) setHecho('') }} disparador={<Boton tono="principal">{abono ? <Undo2 size={17} aria-hidden /> : <Banknote size={17} aria-hidden />}{boton}</Boton>}>
        <Formulario accion={pagar.bind(null, empresaId, id)} boton={t('pagos.guardar')} enviando={t('pagos.guardando')} alTerminar={(r) => { setAbierto(false); setHecho(r.mensaje ?? '') }}>
          {(r) => {
            const v = r.valores ?? { importe: sugerido, fecha: hoy, medio: 'banco' }
            const campo = (nombre: string) => ({ nombre, defaultValue: v[nombre], error: r.errores?.[nombre] })
            return <>
              <Campo {...campo('importe')} etiqueta={t('cobros.importe')} ayuda={t(abono ? 'pagos.recibirAyuda' : 'pagos.importeAyuda', { pendiente })} inputMode="decimal" autoComplete="off" />
              <Campo {...campo('fecha')} etiqueta={t('cobros.fecha')} type="date" max={hoy} />
              <Campo {...campo('medio')} etiqueta={t(abono ? 'cobros.medio' : 'pagos.medio')}>{(['banco', 'caja'] as const).map((m) => <option key={m} value={m}>{t(`medios.${m}`)}</option>)}{tarjetas.filter((x) => x.activa).map((x) => <option key={x.id} value={`tarjeta:${x.id}`}>{t('tarjetas.pago', { nombre: x.nombre })}</option>)}</Campo>
            </>
          }}
        </Formulario>
      </Dialogo>}
      {hecho && <Aviso tono="correcto" className="basis-full">{hecho}</Aviso>}
    </>
  )
}

export const AnularPago = ({ empresaId, id, importe }: { empresaId: string; id: string; importe: string }) =>
  <Confirmar boton={t('cobros.anular')} etiqueta={t('pagos.anularDe', { importe })} titulo={t('pagos.anularTitulo', { importe })} texto={t('pagos.anularTexto')} confirmar={t('cobros.anular')} accion={() => anular(empresaId, id)} />

export const Reabrir = ({ empresaId, id }: { empresaId: string; id: string }) =>
  <Confirmar boton={t('compras.corregir')} titulo={t('compras.corregirTitulo')} texto={t('compras.corregirTexto')} confirmar={t('compras.corregir')} accion={() => reabrir(empresaId, id)} />
