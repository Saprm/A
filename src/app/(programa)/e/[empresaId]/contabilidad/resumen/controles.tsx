'use client'
import { Lock, LockOpen } from 'lucide-react'
import { useState } from 'react'
import { Confirmar } from '@/componentes/confirmar'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario } from '@/componentes/formulario'
import { Boton, Campo } from '@/componentes/ui'
import { t } from '@/textos'
import { cerrar, reabrir } from './acciones'

export const CerrarMes = ({ empresaId, mes, nombre, faltan }: { empresaId: string; mes: string; nombre: string; /** Avisa, pero no impide cerrar. */ faltan: string[] }) => (
  <Confirmar tranquilo boton={t('meses.cerrar')} titulo={t('meses.cerrarTitulo', { mes: nombre })} texto={t('meses.cerrarTexto')} confirmar={t(faltan.length ? 'meses.cerrarIgual' : 'meses.cerrar')} accion={() => cerrar(empresaId, mes)} disparador={<Boton tono="principal"><Lock size={16} aria-hidden />{t('meses.cerrar')}</Boton>}>
    {faltan.length > 0 && <div className="mb-5 rounded-xl bg-aviso-fondo px-4 py-3"><p className="font-semibold text-aviso">{t('meses.quedan')}</p><ul className="mt-1 list-disc pl-5">{faltan.map((x) => <li key={x}>{x}</li>)}</ul></div>}
  </Confirmar>
)

export function ReabrirMes({ empresaId, mes, nombre }: { empresaId: string; mes: string; nombre: string }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <Dialogo titulo={t('meses.reabrirTitulo', { mes: nombre })} descripcion={t('meses.reabrirTexto')} abierto={abierto} alCambiar={setAbierto} disparador={<Boton><LockOpen size={16} aria-hidden />{t('meses.reabrir')}</Boton>}>
      <Formulario accion={reabrir.bind(null, empresaId, mes)} boton={t('meses.reabrir')} alTerminar={() => setAbierto(false)}>{(r) => <Campo nombre="motivo" etiqueta={t('meses.motivo')} placeholder={t('meses.motivoEjemplo')} autoComplete="off" defaultValue={r.valores?.motivo} error={r.errores?.motivo} />}</Formulario>
    </Dialogo>
  )
}
