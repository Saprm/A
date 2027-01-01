import { Plus } from 'lucide-react'
import Link from '@/componentes/enlace'
import { notFound } from 'next/navigation'
import { Dato } from '@/componentes/listado'
import { Titulo } from '@/componentes/pagina'
import { Estado, EstadoCompra, EstadoDe } from '@/componentes/situacion'
import { Aviso, estiloBoton, Panel } from '@/componentes/ui'
import { entorno } from '@/config/entorno'
import { situacionCompra } from '@/modulos/compras/calculo'
import { listarGastos } from '@/modulos/compras/servicio'
import { impuestosEn, obtenerContacto } from '@/modulos/contactos/servicio'
import { listarCampos, obtenerFicha } from '@/modulos/contactos/ficha'
import { enUnaLinea, type TipoCampo } from '@/modulos/contactos/tipos'
import { euros, numero, paraEditar } from '@/modulos/dinero/calculo'
import { fecha, hoy } from '@/modulos/dinero/fechas'
import { esUE, PAISES } from '@/modulos/paises'
import { listarPrevios } from '@/modulos/previos/servicio'
import { RUTA_PREVIO, situacionPrevio } from '@/modulos/previos/tipos'
import { puedeGastos } from '@/modulos/permisos/calculo'
import { exigirArea, exigirId } from '@/modulos/sesion/servicio'
import { situacion } from '@/modulos/ventas/calculo'
import { listarTarifas } from '@/modulos/tarifas/servicio'
import { listarFacturas } from '@/modulos/ventas/servicio'
import { fechaHora, tamano, t } from '@/textos'
import { Archivos, Direcciones, Personas, Vies } from '../ficha'
import { Eliminar, FormularioContacto, Recuperar } from '../controles'

export const metadata = { title: t('contactos.titulo') }

const verCampo = (tipo: TipoCampo, v: string, editar = false) => (!v ? '' : tipo === 'numero' ? (editar ? paraEditar : numero)(v) : tipo === 'fecha' && !editar ? fecha(v) : v)

export default async function Contacto({ params }: { params: Promise<{ empresaId: string; contactoId: string }> }) {
  const { empresaId, contactoId } = await params
  const { contexto, cambia, rol } = await exigirArea(empresaId, 'ventas')
  const k = await obtenerContacto(contexto, exigirId(contactoId))
  if (!k) notFound()
  const [facturas, previos, impuestos, tarifas, propios, ficha, gastos] = await Promise.all([listarFacturas(contexto, { contactoId }, 10), listarPrevios(contexto, { contactoId }, 10), impuestosEn(contexto, hoy()), listarTarifas(contexto), listarCampos(contexto), obtenerFicha(contexto, contactoId), puedeGastos(rol, 'ver') ? listarGastos(contexto, { contactoId }, 10) : null])
  const suyo = { empresaId, contactoId, cambia: cambia && !k.eliminadoEn }
  const s = (v: string | null) => v ?? ''
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={k.razonSocial} texto={k.nombreComercial ?? undefined} ayuda={t('contactos.ayuda')}>
        {cambia && !k.eliminadoEn && k.esCliente && <Link href={`/e/${empresaId}/ventas/facturas/nueva?contacto=${k.id}`} className={estiloBoton({ tono: 'principal' })}><Plus size={16} aria-hidden />{t('contactos.nuevaFactura')}</Link>}
        {puedeGastos(rol, 'cambiar') && !k.eliminadoEn && k.esProveedor && <Link href={`/e/${empresaId}/compras/gastos/nuevo?proveedor=${k.id}`} className={estiloBoton(k.esCliente ? undefined : { tono: 'principal' })}><Plus size={16} aria-hidden />{t('compras.nuevoDe')}</Link>}
      </Titulo>
      {k.eliminadoEn && <div className="flex flex-wrap items-center gap-3"><Aviso tono="aviso">{t('contactos.enPapelera')}</Aviso>{cambia && <Recuperar empresaId={empresaId} id={k.id} />}</div>}
      <div className="grid items-start gap-5 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          {cambia ? <FormularioContacto empresaId={empresaId} id={k.id} propios={propios} tarifas={tarifas} retenciones={impuestos.filter((x) => x.clase === 'retencion')} inicial={{
            esCliente: k.esCliente ? 'on' : '', esProveedor: k.esProveedor ? 'on' : '', tipo: k.tipo, pais: k.pais, recargo: k.recargo ? 'on' : '', razonSocial: k.razonSocial, nombreComercial: s(k.nombreComercial), nif: s(k.nif), direccion: s(k.direccion), codigoPostal: s(k.codigoPostal),
            municipio: s(k.municipio), provincia: s(k.provincia), email: s(k.email), telefono: s(k.telefono), formaPago: k.formaPago, diasVencimiento: String(k.diasVencimiento), iban: s(k.iban), retencion: s(k.retencion), tarifaId: s(k.tarifaId), etiquetas: k.etiquetas.join(', '), notas: s(k.notas),
            ...Object.fromEntries(propios.map((x) => [`campo_${x.id}`, verCampo(x.tipo, k.campos[x.id] ?? '', true)])),
          }} /> : (
            <dl className="grid gap-4 sm:grid-cols-2">
              <Dato nombre={t('contactos.nif')}>{k.nif}</Dato><Dato nombre={t('contactos.tipo')}>{t(`tiposContacto.${k.tipo}`)}</Dato>
              <Dato nombre={t('contactos.domicilio')}>{[k.direccion, k.codigoPostal, k.municipio, k.provincia, k.pais === 'ES' ? null : PAISES[k.pais]].filter(Boolean).join(', ')}</Dato><Dato nombre={t('empresa.email')}>{k.email}</Dato>
              <Dato nombre={t('empresa.telefono')}>{k.telefono}</Dato><Dato nombre={t('contactos.formaPago')}>{t(`formasPago.${k.formaPago}`)}</Dato>{k.tarifa && <Dato nombre={t('tarifas.una')}>{k.tarifa}</Dato>}<Dato nombre={t('contactos.notas')}>{k.notas}</Dato>
              {propios.map((x) => <Dato key={x.id} nombre={x.nombre}>{verCampo(x.tipo, k.campos[x.id] ?? '')}</Dato>)}
            </dl>
          )}
        </Panel>
        <div className="flex min-w-0 flex-col gap-5">
          <section className="rounded-panel bg-principal p-5 text-sobre-principal">
            <h2>{t('contactos.pendiente')}</h2><p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{euros(k.pendiente)}</p>
            <p className="mt-3 text-sm">{t('contactos.facturado')}: <span className="font-semibold tabular-nums">{euros(k.facturado)}</span></p>
            <p className="text-sm">{t('contactos.cuenta')}: <span className="font-semibold tabular-nums">{k.cuentaCliente ?? t('contactos.sinCuenta')}</span></p>
            {!!gastos?.cuantos && <p className="mt-3 border-t border-sobre-principal/25 pt-3 text-sm">{t('compras.aProveedor')}: <span className="font-semibold tabular-nums">{euros(gastos.pendiente)}</span></p>}
            {k.cuentaProveedor && <p className="text-sm">{t('compras.cuentaDe')}: <span className="font-semibold tabular-nums">{k.cuentaProveedor}</span></p>}
          </section>
          {k.nif && k.pais !== 'ES' && esUE(k.pais) && <Vies {...suyo} valido={k.viesValido} nombre={k.viesNombre} fecha={k.viesEn && fechaHora(k.viesEn)} cambiado={!!k.viesNif && k.viesNif !== k.nif} />}
          <Personas {...suyo} lista={ficha.personas} />
          <Direcciones {...suyo} pais={k.pais} lista={ficha.direcciones.map((d) => ({ ...d, linea: enUnaLinea(d) }))} />
          <Archivos {...suyo} prueba={entorno.demostracion} lista={ficha.adjuntos.map((a) => ({ id: a.id, nombre: a.nombre, detalle: `${tamano(a.bytes)}, ${fecha(hoy(a.creadoEn))}`, papelera: !!a.eliminadoEn }))} />
          <Panel>
            <h2 className="mb-1 text-lg font-semibold">{t('contactos.documentos')}</h2>
            {!facturas.filas.length && <p className="text-suave">{t('contactos.sinDocumentos')}</p>}
            <ul className="divide-y divide-linea">{facturas.filas.map((f) => (
              <li key={f.id}><Link href={`/e/${empresaId}/ventas/facturas/${f.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 transition-colors hover:text-principal">
                <span className="font-medium">{f.codigo ?? t('ventas.sinNumero')}</span><span className="text-sm text-suave">{fecha(f.fecha)}</span><span className="ml-auto tabular-nums">{euros(f.total)}</span><Estado s={situacion(f, hoy())} /></Link></li>
            ))}</ul>
            {facturas.cuantos > 10 && <Link href={`/e/${empresaId}/ventas/facturas?q=${encodeURIComponent(k.razonSocial)}`} className={estiloBoton({ tono: 'discreto' })}>{t('inicio.verTodas')}</Link>}
          </Panel>
          {!!gastos?.cuantos && <Panel>
            <h2 className="mb-1 text-lg font-semibold">{t('compras.contacto')}</h2>
            <ul className="divide-y divide-linea">{gastos.filas.map((x) => (
              <li key={x.id}><Link href={`/e/${empresaId}/compras/gastos/${x.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 transition-colors hover:text-principal">
                <span className="font-medium">{x.numero ?? x.codigo ?? t(`clasesCompra.${x.clase}`)}</span><span className="text-sm text-suave">{fecha(x.fecha)}</span><span className="ml-auto tabular-nums">{euros(x.total)}</span><EstadoCompra s={situacionCompra(x)} /></Link></li>
            ))}</ul>
            {gastos.cuantos > 10 && <Link href={`/e/${empresaId}/compras/gastos?q=${encodeURIComponent(k.razonSocial)}`} className={estiloBoton({ tono: 'discreto' })}>{t('inicio.verTodas')}</Link>}
          </Panel>}
          {previos.filas.length > 0 && <Panel>
            <h2 className="mb-1 text-lg font-semibold">{t('contactos.previos')}</h2>
            <ul className="divide-y divide-linea">{previos.filas.map((x) => (
              <li key={x.id}><Link href={`/e/${empresaId}/ventas/${RUTA_PREVIO[x.clase]}/${x.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 transition-colors hover:text-principal">
                <span className="font-medium">{t(`clases.${x.clase}`)} {x.codigo ?? ''}</span><span className="text-sm text-suave">{fecha(x.fecha)}</span><span className="ml-auto tabular-nums">{euros(x.total)}</span><EstadoDe s={situacionPrevio(x, hoy())} /></Link></li>
            ))}</ul>
          </Panel>}
          {cambia && !k.eliminadoEn && <div><Eliminar empresaId={empresaId} id={k.id} nombre={k.razonSocial} /></div>}
        </div>
      </div>
    </div>
  )
}
