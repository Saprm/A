'use client'
import { CamposEmpresa } from '@/componentes/campos-empresa'
import { Formulario } from '@/componentes/formulario'
import { t } from '@/textos'
import { crear } from '../acciones'

export function FormularioNueva() {
  return <Formulario accion={crear} boton={t('empresa.crear')} enviando={t('empresa.creando')} borrador="empresa-nueva">{(r) => <CamposEmpresa r={r} />}</Formulario>
}
