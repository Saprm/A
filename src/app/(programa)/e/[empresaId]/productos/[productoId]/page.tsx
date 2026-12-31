import { notFound } from 'next/navigation'
import { Titulo } from '@/componentes/pagina'
import { Aviso, Panel } from '@/componentes/ui'
import { impuestosEn } from '@/modulos/contactos/servicio'
import { paraEditar } from '@/modulos/dinero/calculo'
import { hoy } from '@/modulos/dinero/fechas'
import { obtenerProducto } from '@/modulos/productos/servicio'
import { exigirArea, exigirId } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { Eliminar, FormularioProducto, Recuperar } from '../controles'

export const metadata = { title: t('productos.titulo') }

export default async function Producto({ params }: { params: Promise<{ empresaId: string; productoId: string }> }) {
  const { empresaId, productoId } = await params
  const { contexto } = await exigirArea(empresaId, 'productos', 'cambiar')
  const x = await obtenerProducto(contexto, exigirId(productoId))
  if (!x) notFound()
  const ivas = (await impuestosEn(contexto, hoy())).filter((i) => i.clase === 'iva')
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={x.nombre} ayuda={t('productos.ayuda')} />
      {x.eliminadoEn && <div className="flex flex-wrap items-center gap-3"><Aviso tono="aviso">{t('productos.enPapelera')}</Aviso><Recuperar empresaId={empresaId} id={x.id} /></div>}
      <Panel><FormularioProducto empresaId={empresaId} id={x.id} ivas={ivas} inicial={{ tipo: x.tipo, nombre: x.nombre, referencia: x.referencia ?? '', descripcion: x.descripcion ?? '', precio: paraEditar(x.precio, 2), iva: x.iva }} /></Panel>
      {!x.eliminadoEn && <div><Eliminar empresaId={empresaId} id={x.id} nombre={x.nombre} /></div>}
    </div>
  )
}
