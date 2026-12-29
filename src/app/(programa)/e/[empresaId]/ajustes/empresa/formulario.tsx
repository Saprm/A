'use client'
import { papelera, editar } from '@/app/(programa)/empresas/acciones'
import { CamposEmpresa } from '@/componentes/campos-empresa'
import { Confirmar } from '@/componentes/confirmar'
import { Formulario } from '@/componentes/formulario'
import { t } from '@/textos'

export function FormularioEmpresa({ id, inicial }: { id: string; inicial: Record<string, string> }) {
  return <Formulario accion={editar.bind(null, id)} boton={t('comun.guardar')}>{(r) => <CamposEmpresa r={r} inicial={inicial} />}</Formulario>
}

export function EnviarPapelera({ id, nombre }: { id: string; nombre: string }) {
  return (
    <Confirmar boton={t('ajustesEmpresa.papelera')} titulo={t('ajustesEmpresa.confirmar', { nombre })} texto={t('ajustesEmpresa.confirmarTexto')}
      confirmar={t('ajustesEmpresa.confirmarBoton')} accion={async () => { await papelera(id); return {} }} />
  )
}
