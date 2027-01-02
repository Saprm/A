import { z } from 'zod'
import { numero } from '@/modulos/dinero/calculo'
import { listarContactos } from '@/modulos/contactos/servicio'
import { listarCuentas } from '@/modulos/contabilidad/servicio'
import { buscarCuentasGasto, buscarProveedores, listarGastos } from '@/modulos/compras/servicio'
import { buscarCuentas } from '@/modulos/contabilidad/buscar'
import { cuentasParaElegir } from '@/modulos/contabilidad/manuales'
import { puedeGastos, puedeTodo, puedeVer } from '@/modulos/permisos/calculo'
import { listarPrevios } from '@/modulos/previos/servicio'
import { RUTA_PREVIO } from '@/modulos/previos/tipos'
import { listarProductos } from '@/modulos/productos/servicio'
import { exigirEmpresa } from '@/modulos/sesion/servicio'
import { listarFacturas } from '@/modulos/ventas/servicio'
import { conTarifa } from '@/modulos/tarifas/servicio'
import { t } from '@/textos'

/** Búsquedas de los campos que proponen opciones y del buscador general. Cada rol encuentra solo lo que puede ver. */
export async function GET(peticion: Request, { params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { contexto: c, rol, empresa } = await exigirEmpresa(empresaId)
  const p = new URL(peticion.url).searchParams
  const q = (p.get('q') ?? '').slice(0, 100), que = p.get('que')
  const ventas = puedeVer(rol, 'ventas'), productos = puedeVer(rol, 'productos')
  if (que === 'clientes') {
    const { filas } = ventas ? await listarContactos(c, { q, uso: 'cliente' }, 8) : { filas: [] }
    return Response.json(filas.map((x) => ({ id: x.id, nombre: x.razonSocial, nif: x.nif })))
  }
  if (que === 'productos') {
    const { filas } = productos ? await listarProductos(c, { q }, 8) : { filas: [] }
    const contacto = z.uuid().safeParse(p.get('contacto'))
    const suyas = contacto.success && ventas ? await conTarifa(c, contacto.data, filas) : filas
    return Response.json(suyas.map((x) => ({ id: x.id, nombre: x.nombre, tipo: x.tipo, precio: x.precio, verPrecio: numero(x.precio, 2), iva: x.iva })))
  }
  if (que === 'proveedores' || que === 'cuentas-gasto') {
    if (!puedeGastos(rol, 'cambiar')) return Response.json([])
    return Response.json(await (que === 'proveedores' ? buscarProveedores : buscarCuentasGasto)(c, q))
  }
  if (que === 'ingresos') return Response.json(puedeTodo(rol, 'contabilidad') ? buscarCuentas((await cuentasParaElegir(c)).filter((x) => x.codigo.startsWith('7')), q).map((x) => ({ ...x, id: x.codigo })) : [])
  if (!q.trim()) return Response.json([])
  const base = `/e/${empresaId}`
  const [f, d, k, a, u, g] = await Promise.all([
    ventas ? listarFacturas(c, { q }, 5) : null, ventas ? listarPrevios(c, { q }, 5) : null, ventas ? listarContactos(c, { q }, 5) : null, productos ? listarProductos(c, { q }, 5) : null, puedeVer(rol, 'contabilidad') && empresa.modo === 'completa' ? listarCuentas(c, { q }) : null, puedeGastos(rol, 'ver') ? listarGastos(c, { q }, 5) : null,
  ])
  return Response.json([
    ...(f?.filas ?? []).map((x) => ({ nombre: `${x.codigo ?? t('ventas.sinNumero')} · ${x.cliente ?? t('ventas.sinCliente')}`, href: `${base}/ventas/facturas/${x.id}`, grupo: t('buscador.facturas') })),
    ...(d?.filas ?? []).map((x) => ({ nombre: `${x.codigo ?? t('ventas.sinNumero')} · ${x.cliente ?? t('ventas.sinCliente')}`, href: `${base}/ventas/${RUTA_PREVIO[x.clase]}/${x.id}`, grupo: t(`clases.${x.clase}`) })),
    ...(g?.filas ?? []).map((x) => ({ nombre: [x.codigo ?? t('compras.porConfirmar'), x.proveedor ?? t('compras.sinProveedor'), x.numero].filter(Boolean).join(' · '), href: `${base}/compras/gastos/${x.id}`, grupo: t('buscador.gastos') })),
    ...(k?.filas ?? []).map((x) => ({ nombre: x.razonSocial, href: `${base}/contactos/${x.id}`, grupo: t('buscador.contactos') })),
    ...(a?.filas ?? []).map((x) => ({ nombre: x.nombre, href: `${base}/productos/${x.id}`, grupo: t('buscador.productos') })),
    ...(u ?? []).slice(0, 5).map((x) => ({ nombre: `${x.codigo} · ${x.nombre}`, href: `${base}/contabilidad/mayor?cuenta=${x.codigo}`, grupo: t('buscador.cuentas') })),
  ])
}
