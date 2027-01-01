import { Download, Package, Plus } from 'lucide-react'
import Link from '@/componentes/enlace'
import { Filtros, Selector } from '@/componentes/filtros'
import { celda, conFiltros, leerPagina, Paginas, Th, Vacio, type Parametros } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { cx, estiloBoton, Panel, Pildora } from '@/componentes/ui'
import { impuestosEn } from '@/modulos/contactos/servicio'
import { numero } from '@/modulos/dinero/calculo'
import { hoy } from '@/modulos/dinero/fechas'
import { listarProductos, POR_PAGINA } from '@/modulos/productos/servicio'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

export const metadata = { title: t('productos.titulo') }

export default async function Productos({ params, searchParams }: { params: Promise<{ empresaId: string }>; searchParams: Promise<Parametros> }) {
  const { empresaId } = await params
  const p = await searchParams
  const { contexto, cambia } = await exigirArea(empresaId, 'productos')
  const tipo = p.tipo === 'producto' || p.tipo === 'servicio' ? p.tipo : undefined
  const papelera = p.papelera === 'si'
  const [{ filas, cuantos }, impuestos] = await Promise.all([listarProductos(contexto, { q: p.q, tipo, pagina: leerPagina(p), papelera }), impuestosEn(contexto, hoy())])
  const iva = new Map(impuestos.map((x) => [x.clave, x.nombre]))
  const base = `/e/${empresaId}/productos`
  const nuevo = cambia && <Link href={`${base}/nuevo`} className={estiloBoton({ tono: 'principal' })}><Plus size={16} aria-hidden />{t('productos.nuevo')}</Link>
  const vacio = !cuantos && !p.q && !tipo && !papelera
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={t(papelera ? 'comun.papelera' : 'productos.titulo')} texto={t('productos.texto')} ayuda={t('productos.ayuda')}>{!vacio && nuevo}</Titulo>
      {vacio ? <Vacio Icono={Package} titulo={t('productos.vacio')} texto={t('productos.vacioTexto')}>{nuevo}</Vacio> : (
        <Panel>
          <Filtros q={p.q} buscar={t('comun.buscar')} conservar={{ papelera: p.papelera }}>
            <Selector nombre="tipo" etiqueta={t('productos.tipo')} valor={tipo} opciones={[['', t('productos.solo')], ['producto', t('tiposProducto.producto')], ['servicio', t('tiposProducto.servicio')]]} />
            <a href={`/e/${empresaId}/exportar${conFiltros({ q: p.q, tipo }, { que: 'productos' })}`} className={estiloBoton()}><Download size={16} aria-hidden />{t('comun.exportar')}</a>
          </Filtros>
          {!filas.length ? <p className="pt-5 text-suave">{t('comun.sinResultados')}</p> : (
            <table className="mt-4 w-full">
              <thead><tr><Th>{t('productos.nombre')}</Th><Th className="hidden md:table-cell">{t('productos.referencia')}</Th><Th className="hidden sm:table-cell">{t('productos.tipo')}</Th><Th className="hidden sm:table-cell">{t('productos.iva')}</Th><Th derecha>{t('productos.precio')}</Th></tr></thead>
              <tbody className="divide-y divide-linea">{filas.map((x) => (
                <tr key={x.id} className="relative transition-colors duration-150 hover:bg-tinte/60">
                  <td className={celda}>{cambia ? <Link href={`${base}/${x.id}`} className="font-medium break-words after:absolute after:inset-0">{x.nombre}</Link> : <span className="font-medium">{x.nombre}</span>}</td>
                  <td className={cx(celda, 'hidden md:table-cell')}>{x.referencia}</td><td className={cx(celda, 'hidden sm:table-cell')}><Pildora tono="neutro">{t(`tiposProducto.${x.tipo}`)}</Pildora></td>
                  <td className={cx(celda, 'hidden sm:table-cell')}>{iva.get(x.iva) ?? x.iva}</td><td className={cx(celda, 'text-right whitespace-nowrap')}>{numero(x.precio, 2)} €</td>
                </tr>
              ))}</tbody>
            </table>
          )}
          <Paginas p={p} cuantos={cuantos} porPagina={POR_PAGINA} />
        </Panel>
      )}
      {cambia && <p><Link href={papelera ? base : `${base}?papelera=si`} className={estiloBoton({ tono: 'discreto' })}>{t(papelera ? 'comun.volver' : 'comun.papelera')}</Link></p>}
    </div>
  )
}
