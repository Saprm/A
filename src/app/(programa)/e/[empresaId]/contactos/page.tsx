import { Download, Plus, UsersRound } from 'lucide-react'
import Link from '@/componentes/enlace'
import { Filtros, Selector } from '@/componentes/filtros'
import { celda, conFiltros, leerPagina, Paginas, Th, Vacio, type Parametros } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { cx, estiloBoton, Panel, Pildora } from '@/componentes/ui'
import { listarContactos, POR_PAGINA } from '@/modulos/contactos/servicio'
import { euros } from '@/modulos/dinero/calculo'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'

export const metadata = { title: t('contactos.titulo') }

export default async function Contactos({ params, searchParams }: { params: Promise<{ empresaId: string }>; searchParams: Promise<Parametros> }) {
  const { empresaId } = await params
  const p = await searchParams
  const { contexto, cambia } = await exigirArea(empresaId, 'ventas')
  const uso = p.uso === 'cliente' || p.uso === 'proveedor' ? p.uso : undefined
  const papelera = p.papelera === 'si'
  const { filas, cuantos } = await listarContactos(contexto, { q: p.q, uso, orden: p.orden === 'pendiente' ? 'pendiente' : 'nombre', pagina: leerPagina(p), papelera })
  const base = `/e/${empresaId}/contactos`
  const nuevo = cambia && <Link href={`${base}/nuevo`} className={estiloBoton({ tono: 'principal' })}><Plus size={16} aria-hidden />{t('contactos.nuevo')}</Link>
  const vacio = !cuantos && !p.q && !uso && !papelera
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={t(papelera ? 'comun.papelera' : 'contactos.titulo')} texto={t('contactos.texto')} ayuda={t('contactos.ayuda')}>{!vacio && nuevo}</Titulo>
      {vacio ? <Vacio Icono={UsersRound} titulo={t('contactos.vacio')} texto={t('contactos.vacioTexto')}>{nuevo}</Vacio> : (
        <Panel>
          <Filtros q={p.q} buscar={t('comun.buscar')} conservar={{ orden: p.orden, papelera: p.papelera }}>
            <Selector nombre="uso" etiqueta={t('contactos.uso')} valor={uso} opciones={[['', t('comun.todos')], ['cliente', t('contactos.clientes')], ['proveedor', t('contactos.proveedores')]]} />
            <a href={`/e/${empresaId}/exportar${conFiltros({ q: p.q, uso }, { que: 'contactos' })}`} className={estiloBoton()}><Download size={16} aria-hidden />{t('comun.exportar')}</a>
          </Filtros>
          {!filas.length ? <p className="pt-5 text-suave">{t('comun.sinResultados')}</p> : (
            <table className="mt-4 w-full">
              <thead><tr><Th>{t('contactos.nombre')}</Th><Th className="hidden md:table-cell">{t('contactos.nif')}</Th><Th className="hidden lg:table-cell">{t('contactos.municipio')}</Th><Th className="hidden sm:table-cell">{t('contactos.uso')}</Th><Th derecha ordenar={{ p, campo: 'pendiente', nombre: t('contactos.pendiente') }}>{t('contactos.pendiente')}</Th></tr></thead>
              <tbody className="divide-y divide-linea">{filas.map((x) => (
                <tr key={x.id} className="relative transition-colors duration-150 hover:bg-tinte/60">
                  <td className={cx(celda, 'min-w-0')}><Link href={`${base}/${x.id}`} className="font-medium break-words after:absolute after:inset-0">{x.razonSocial}</Link>{x.nombreComercial && <span className="block text-sm text-suave">{x.nombreComercial}</span>}</td>
                  <td className={cx(celda, 'hidden md:table-cell')}>{x.nif}</td><td className={cx(celda, 'hidden lg:table-cell')}>{x.municipio}</td>
                  <td className={cx(celda, 'hidden sm:table-cell')}><span className="flex flex-wrap gap-1.5">{x.esCliente && <Pildora tono="neutro">{t('contactos.cliente')}</Pildora>}{x.esProveedor && <Pildora tono="neutro">{t('contactos.proveedor')}</Pildora>}</span></td>
                  <td className={cx(celda, 'text-right whitespace-nowrap', !x.pendiente && 'text-suave')}>{euros(x.pendiente)}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
          <Paginas p={p} cuantos={cuantos} porPagina={POR_PAGINA} />
        </Panel>
      )}
      <p><Link href={papelera ? base : `${base}?papelera=si`} className={estiloBoton({ tono: 'discreto' })}>{t(papelera ? 'comun.volver' : 'comun.papelera')}</Link></p>
    </div>
  )
}
