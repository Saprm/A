'use client'
import { useTransition } from 'react'
import type { OpcionImpuesto } from '@/componentes/campos-contacto'
import { Confirmar } from '@/componentes/confirmar'
import { Formulario } from '@/componentes/formulario'
import { Boton, Campo, estiloEntrada } from '@/componentes/ui'
import { TIPOS_PRODUCTO } from '@/modulos/ventas/tipos'
import { t } from '@/textos'
import { guardar, papelera } from './acciones'

export function FormularioProducto({ empresaId, id, inicial, ivas }: { empresaId: string; id?: string; inicial: Record<string, string>; ivas: OpcionImpuesto[] }) {
  return (
    <Formulario accion={guardar.bind(null, empresaId, id ?? null)} boton={t(id ? 'comun.guardar' : 'productos.crear')} enviando={id ? undefined : t('productos.creando')} borrador={id ? undefined : `producto-${empresaId}`}>
      {(r) => {
        const v = r.valores ?? inicial
        const campo = (nombre: string) => ({ nombre, defaultValue: v[nombre], error: r.errores?.[nombre] })
        return (
          <div className="grid gap-4 sm:grid-cols-6">
            <Campo {...campo('nombre')} etiqueta={t('productos.nombre')} required autoComplete="off" className="sm:col-span-4" />
            <Campo {...campo('tipo')} etiqueta={t('productos.tipo')} className="sm:col-span-2">{TIPOS_PRODUCTO.map((x) => <option key={x} value={x}>{t(`tiposProducto.${x}`)}</option>)}</Campo>
            <Campo {...campo('precio')} etiqueta={t('productos.precio')} ayuda={t('productos.precioAyuda')} inputMode="decimal" autoComplete="off" className="sm:col-span-2" />
            <Campo {...campo('iva')} etiqueta={t('productos.iva')} className="sm:col-span-2">{ivas.map((x) => <option key={x.clave} value={x.clave}>{x.nombre}</option>)}</Campo>
            <Campo {...campo('referencia')} etiqueta={t('productos.referencia')} opcional autoComplete="off" className="sm:col-span-2" />
            <div className="sm:col-span-6"><label htmlFor="descripcion" className="mb-1.5 block font-medium">{t('productos.descripcion')}<span className="font-normal text-suave"> ({t('comun.opcional')})</span></label>
              <textarea id="descripcion" name="descripcion" rows={3} defaultValue={v.descripcion} className={estiloEntrada} />{r.errores?.descripcion && <p className="mt-1.5 text-sm font-medium text-error">{r.errores.descripcion}</p>}</div>
          </div>
        )
      }}
    </Formulario>
  )
}
export function Eliminar({ empresaId, id, nombre }: { empresaId: string; id: string; nombre: string }) {
  return <Confirmar boton={t('comun.eliminar')} titulo={t('productos.eliminarTitulo', { nombre })} texto={t('productos.eliminarTexto')} confirmar={t('comun.eliminar')} accion={async () => { await papelera(empresaId, id, true); return {} }} />
}
export function Recuperar({ empresaId, id }: { empresaId: string; id: string }) {
  const [pendiente, empezar] = useTransition()
  return <Boton disabled={pendiente} onClick={() => empezar(() => papelera(empresaId, id, false))}>{t('comun.recuperar')}</Boton>
}
