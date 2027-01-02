import { Armchair, Plus } from 'lucide-react'
import Link from '@/componentes/enlace'
import { Vacio } from '@/componentes/listado'
import { Flecha } from '@/componentes/movimiento'
import { Titulo } from '@/componentes/pagina'
import { cx, estiloBoton, Panel, Pildora } from '@/componentes/ui'
import { ultimoMesAcabado } from '@/modulos/activos/calculo'
import { listarActivos } from '@/modulos/activos/servicio'
import { euros, sumar } from '@/modulos/dinero/calculo'
import { fecha, hoy } from '@/modulos/dinero/fechas'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { Apuntar } from './controles'

export const metadata = { title: t('activos.titulo') }

export default async function Activos({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params, { contexto, cambia } = await exigirArea(empresaId, 'contabilidad'), base = `/e/${empresaId}/contabilidad/activos`
  const { lista, sinFicha, pendientes } = await listarActivos(contexto), hasta = ultimoMesAcabado(hoy()), falta = sumar(pendientes.flatMap((x) => x.tramos.map((y) => y.importe)))
  const nuevo = cambia && <Link href={`${base}/nuevo`} className={estiloBoton({ tono: lista.length ? 'principal' : sinFicha.length ? 'normal' : 'principal' })}><Plus size={16} aria-hidden />{t('activos.nuevo')}</Link>
  return (
    <>
      <Titulo titulo={t('activos.titulo')} texto={t('activos.texto')} ayuda={t('activos.ayuda')}>{lista.length > 0 && nuevo}</Titulo>
      {pendientes.length > 0 && <Panel className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-1 basis-60"><h2 className="text-lg font-semibold">{t('activos.pendiente')}</h2><p className="mt-0.5 text-suave">{t('activos.pendienteTexto', { fecha: fecha(hasta), importe: euros(falta) })}</p></div>
        {cambia && <Apuntar empresaId={empresaId} hasta={hasta} lineas={pendientes.flatMap((x) => x.tramos.map((y): [string, string] => [t('activos.linea', { nombre: x.nombre, fecha: fecha(y.fecha) }), euros(y.importe)]))} />}
      </Panel>}
      {sinFicha.length > 0 && <Panel><h2 className="text-lg font-semibold">{t('activos.sinFicha')}</h2><p className="mt-0.5 text-suave">{t('activos.sinFichaTexto')}</p>
        <ul className="mt-2 divide-y divide-linea">{sinFicha.map((x) => { const nombre = x.concepto || x.nombreCuenta; return (
          <li key={x.compraId + x.cuenta} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3"><span className="min-w-0 flex-1 basis-44"><span className="block font-medium break-words">{nombre}</span><span className="text-sm text-suave">{x.codigo}, {fecha(x.fecha)}{x.proveedor && `, ${x.proveedor}`}</span></span><span className="font-medium whitespace-nowrap tabular-nums">{euros(x.valor)}</span>
            {cambia && <Link href={`${base}/nuevo?compra=${x.compraId}&cuenta=${x.cuenta}`} aria-label={t('activos.hacerFichaDe', { nombre })} className={estiloBoton()}>{t('activos.hacerFicha')}</Link>}</li>) })}</ul></Panel>}
      {!lista.length ? <Vacio Icono={Armchair} titulo={t('activos.vacio')} texto={t('activos.vacioTexto')}>{nuevo}</Vacio> : (
        <Panel><h2 className="sr-only">{t('activos.activosDe')}</h2><ul className="divide-y divide-linea">{lista.map((x) => {
          const neto = x.valor - x.amortizado, parte = Number((x.amortizado * 100n) / x.valor)
          return <li key={x.id}><Link href={`${base}/${x.id}`} className="group flex flex-wrap items-center gap-x-4 gap-y-1.5 py-3 transition-colors hover:text-principal">
            <span className={cx('min-w-0 flex-1 basis-32', x.bajaFecha && 'text-suave')}><span className="block font-medium break-words">{x.nombre}</span><span className="text-sm text-suave">{t(`tiposActivo.${x.tipo}`)}, {fecha(x.fechaCompra)}</span>
              {!x.bajaFecha && Number(x.porcentaje) > 0 && <span aria-hidden className="mt-1.5 block h-1.5 max-w-56 overflow-hidden rounded-full bg-tinte"><span className="barra block h-full rounded-full bg-principal" style={{ width: `${parte}%` }} /></span>}</span>
            {x.bajaFecha ? <Pildora tono="neutro">{t(x.bajaMotivo === 'venta' ? 'activos.vendido' : 'activos.deBaja')}</Pildora> : <><Cifra k={t('activos.compro')} v={x.valor} className="max-sm:hidden" /><Cifra k={t('activos.queda')} v={neto} fuerte /></>}<Flecha size={16} /></Link></li>
        })}</ul></Panel>
      )}
    </>
  )
}
const Cifra = ({ k, v, fuerte, className }: { k: string; v: bigint; fuerte?: boolean; className?: string }) => <span className={cx('text-right', className)}><span className="block text-sm text-suave">{k}</span><span className={cx('whitespace-nowrap tabular-nums', fuerte && 'font-semibold')}>{euros(v)}</span></span>
