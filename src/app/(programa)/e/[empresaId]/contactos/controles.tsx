'use client'
import { CamposContacto, type CampoPropio, type OpcionImpuesto } from '@/componentes/campos-contacto'
import { Confirmar } from '@/componentes/confirmar'
import { Formulario } from '@/componentes/formulario'
import { Boton } from '@/componentes/ui'
import { t } from '@/textos'
import { useTransition } from 'react'
import { crear, editar, papelera } from './acciones'

export function FormularioContacto({ empresaId, id, inicial, retenciones, tarifas, propios }: { propios: CampoPropio[]; empresaId: string; id?: string; inicial: Record<string, string>; retenciones: OpcionImpuesto[]; tarifas: { id: string; nombre: string }[] }) {
  return (
    <Formulario accion={id ? editar.bind(null, empresaId, id) : crear.bind(null, empresaId)} boton={t(id ? 'comun.guardar' : 'contactos.crear')} enviando={id ? undefined : t('contactos.creando')} borrador={id ? undefined : `contacto-${empresaId}`}>
      {(r) => <CamposContacto r={r} inicial={inicial} retenciones={retenciones} tarifas={tarifas} propios={propios} />}
    </Formulario>
  )
}
export function Eliminar({ empresaId, id, nombre }: { empresaId: string; id: string; nombre: string }) {
  return <Confirmar boton={t('comun.eliminar')} titulo={t('contactos.eliminarTitulo', { nombre })} texto={t('contactos.eliminarTexto')} confirmar={t('comun.eliminar')} accion={async () => { await papelera(empresaId, id, true); return {} }} />
}
export function Recuperar({ empresaId, id }: { empresaId: string; id: string }) {
  const [pendiente, empezar] = useTransition()
  return <Boton disabled={pendiente} onClick={() => empezar(() => papelera(empresaId, id, false))}>{t('comun.recuperar')}</Boton>
}
