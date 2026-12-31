'use client'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario } from '@/componentes/formulario'
import { Boton, Campo } from '@/componentes/ui'
import { t } from '@/textos'
import { anadir } from './acciones'

export function AnadirCuenta({ empresaId, cifras }: { empresaId: string; cifras: number }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <Dialogo titulo={t('cuentas.anadir')} abierto={abierto} alCambiar={setAbierto} disparador={<Boton tono="principal"><Plus size={16} aria-hidden />{t('cuentas.anadir')}</Boton>}>
      <Formulario accion={anadir.bind(null, empresaId)} boton={t('cuentas.guardar')} alTerminar={() => setAbierto(false)}>
        {(r) => <>
          <Campo nombre="codigo" etiqueta={t('cuentas.codigo')} ayuda={t('cuentas.codigoAyuda', { n: cifras })} inputMode="numeric" autoComplete="off" defaultValue={r.valores?.codigo} error={r.errores?.codigo} />
          <Campo nombre="nombre" etiqueta={t('cuentas.nombre')} autoComplete="off" defaultValue={r.valores?.nombre} error={r.errores?.nombre} />
        </>}
      </Formulario>
    </Dialogo>
  )
}
