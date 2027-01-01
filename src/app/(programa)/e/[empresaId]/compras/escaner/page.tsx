import { FileText, ImageIcon, Trash2 } from 'lucide-react'
import { Confirmar } from '@/componentes/confirmar'
import Link from '@/componentes/enlace'
import { Titulo } from '@/componentes/pagina'
import { Panel, Pildora } from '@/componentes/ui'
import { euros } from '@/modulos/dinero/calculo'
import { fecha } from '@/modulos/dinero/fechas'
import { porRevisar } from '@/modulos/escaner/servicio'
import { exigirGastos } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { descartar } from './acciones'
import { Subir } from './subir'

export const metadata = { title: t('escaner.titulo') }

export default async function Escaner({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const { contexto, cambia } = await exigirGastos(empresaId), filas = await porRevisar(contexto)
  return (
    <div className="entrada flex flex-col gap-5">
      <Titulo titulo={t('escaner.titulo')} texto={t('escaner.texto')} ayuda={t('escaner.ayuda')} />
      {cambia && <Subir empresaId={empresaId} pendientes={filas.filter((x) => x.estado === 'pendiente').map(({ id, nombre, tipo }) => ({ id, nombre, tipo }))} />}
      <Panel aria-labelledby="titulo-revisar">
        <h2 id="titulo-revisar" className="text-lg font-semibold">{t('escaner.porRevisar')}{filas.length > 0 && <span className="font-normal text-suave"> ({filas.length})</span>}</h2>
        {!filas.length ? <p className="mt-1 text-suave">{t('escaner.nadaPorRevisarTexto')}</p> : (
          <ul className="mt-2 divide-y divide-linea">{filas.map((x) => {
            const Icono = x.tipo === 'pdf' || x.tipo === 'xml' ? FileText : ImageIcon
            return (
              <li key={x.id} className="flex animate-aparecer flex-wrap items-center gap-x-3 gap-y-2 py-3">
                <div className="relative flex min-w-0 flex-1 basis-64 items-center gap-3 rounded-xl transition-colors duration-150 hover:bg-tinte/60">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-tinte text-principal"><Icono size={18} aria-hidden /></span>
                  <span className="min-w-0 flex-1"><Link href={`/e/${empresaId}/compras/gastos/${x.id}`} className="block font-medium break-words after:absolute after:inset-0">{x.proveedor ?? x.nombre}</Link>
                    <span className="block text-sm break-words text-suave">{x.estado === 'leida' && <>{fecha(x.fecha)}{x.proveedor && ', '}</>}{x.proveedor && x.nombre}</span></span>
                  {x.estado === 'leida' && <span className="font-semibold whitespace-nowrap tabular-nums">{euros(x.total)}</span>}
                </div>
                <span className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:pl-13 max-sm:[&>button]:ml-auto">
                  {x.repetido && <Pildora tono="error">{t('escaner.repetido')}</Pildora>}
                  {x.estado === 'pendiente' ? <Pildora tono="neutro">{t('escaner.sinLeer')}</Pildora> : x.estado === 'fallida' ? <Pildora tono="aviso">{t('escaner.noLeido')}</Pildora> : x.dudas.length ? <Pildora tono="aviso">{x.dudas.length === 1 ? t('escaner.unaDuda') : t('escaner.dudas', { n: x.dudas.length })}</Pildora> : <Pildora tono="correcto">{t('escaner.sinDudas')}</Pildora>}
                  {cambia && <Confirmar icono={<Trash2 size={17} aria-hidden />} boton={t('escaner.descartar')} etiqueta={t('escaner.descartarDe', { nombre: x.nombre })} titulo={t('escaner.descartarTitulo')} texto={t('escaner.descartarTexto')} confirmar={t('escaner.descartar')} accion={descartar.bind(null, empresaId, x.id)} />}
                </span>
              </li>
            )
          })}</ul>
        )}
      </Panel>
    </div>
  )
}
