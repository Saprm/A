'use client'
import { ArrowRight, ChevronDown } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useState, useTransition, type ReactNode } from 'react'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario, type Resultado } from '@/componentes/formulario'
import { Girando } from '@/componentes/movimiento'
import { Aviso, Boton, Campo, estiloBoton } from '@/componentes/ui'
import type { Destino, EstadoPrevio } from '@/modulos/previos/tipos'
import { t } from '@/textos'
import { mandarPapelera, pasarA, ponerEstado, renovar } from './acciones'

/** Hace una cosa cada vez, y si no se puede, dice por qué. */
function useAccion() {
  const [pendiente, empezar] = useTransition()
  const [error, setError] = useState('')
  const hacer = (accion: () => Promise<Resultado>) => empezar(async () => { setError(''); const r = await accion(); setError(r?.mensaje ?? '') })
  return { pendiente, error: error && <Aviso tono="error" className="basis-full">{error}</Aviso>, hacer }
}

const elemento = 'flex min-h-10 cursor-pointer items-center gap-3 rounded-xl px-3 outline-none select-none transition-colors duration-150 data-highlighted:bg-tinte'

/** El paso siguiente a la vista, y los demás en un menú. */
export function Pasar({ empresaId, id, destinos }: { empresaId: string; id: string; destinos: Destino[] }) {
  const { pendiente, error, hacer } = useAccion()
  const [primero, ...otros] = destinos
  const nombre = (d: Destino) => t(`pasarA.${d}`)
  return <>
    {otros.length > 0 && <DropdownMenu.Root>
      <DropdownMenu.Trigger className={estiloBoton()} disabled={pendiente}>{t('previos.otroPaso')}<ChevronDown size={15} aria-hidden /></DropdownMenu.Trigger>
      <DropdownMenu.Portal><DropdownMenu.Content align="end" sideOffset={8} className="z-40 w-56 origin-(--radix-dropdown-menu-content-transform-origin) data-[state=closed]:animate-encoger data-[state=open]:animate-crecer rounded-2xl border border-linea bg-panel p-2 shadow-xl">
        {otros.map((d) => <DropdownMenu.Item key={d} className={elemento} onSelect={() => hacer(() => pasarA(empresaId, [id], d))}>{nombre(d)}</DropdownMenu.Item>)}
      </DropdownMenu.Content></DropdownMenu.Portal>
    </DropdownMenu.Root>}
    <Boton tono="principal" disabled={pendiente} onClick={() => hacer(() => pasarA(empresaId, [id], primero!))}>{pendiente ? <Girando /> : <ArrowRight size={16} aria-hidden />}{nombre(primero!)}</Boton>
    {error}
  </>
}

export function CambiarEstado({ empresaId, id, pasos }: { empresaId: string; id: string; pasos: [EstadoPrevio, string][] }) {
  const { pendiente, error, hacer } = useAccion()
  return <div className="flex flex-wrap gap-2.5">{pasos.map(([estado, texto]) => <Boton key={estado} disabled={pendiente} onClick={() => hacer(() => ponerEstado(empresaId, id, estado))}>{texto}</Boton>)}{error}</div>
}

export function RecuperarPrevio({ empresaId, id }: { empresaId: string; id: string }) {
  const { pendiente, error, hacer } = useAccion()
  return <><Boton disabled={pendiente} onClick={() => hacer(() => mandarPapelera(empresaId, id, false))}>{t('comun.recuperar')}</Boton>{error}</>
}

/** Rodea la lista de albaranes: al marcar alguno aparece el botón para hacer su factura. */
export function Juntar({ empresaId, children }: { empresaId: string; children: ReactNode }) {
  const { pendiente, error, hacer } = useAccion()
  const [elegidos, setElegidos] = useState<string[]>([])
  return (
    <form onSubmit={(e) => { e.preventDefault(); hacer(() => pasarA(empresaId, elegidos, 'factura')) }} onChange={(e) => setElegidos([...new FormData(e.currentTarget).getAll('albaran')].map(String))}>
      {children}
      {(elegidos.length > 0 || error) && <div className="sticky bottom-3 z-20 mt-3 flex animate-aparecer flex-wrap items-center justify-end gap-3 rounded-panel border border-linea bg-panel p-3 shadow-xl">{error}
        <span className="text-sm text-suave" role="status">{t(elegidos.length === 1 ? 'previos.unElegido' : 'previos.elegidos', { n: elegidos.length })}</span>
        <Boton type="submit" tono="principal" disabled={pendiente || !elegidos.length}>{pendiente && <Girando />}{t(elegidos.length > 1 ? 'previos.juntar' : 'pasarA.factura')}</Boton></div>}
    </form>
  )
}

export function Renovar({ empresaId, id, fin }: { empresaId: string; id: string; fin: string }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <Dialogo titulo={t('contratos.renovarTitulo')} descripcion={t('contratos.renovarTexto')} abierto={abierto} alCambiar={setAbierto} disparador={<Boton>{t('contratos.renovar')}</Boton>}>
      <Formulario accion={renovar.bind(null, empresaId, id)} boton={t('contratos.renovarBoton')} alTerminar={() => setAbierto(false)}>
        {(r) => <div className="grid gap-4 sm:grid-cols-2">
          <Campo nombre="fin" type="date" etiqueta={t('contratos.fin')} opcional defaultValue={r.valores?.fin ?? fin} error={r.errores?.fin} />
          <Campo nombre="subida" inputMode="decimal" autoComplete="off" etiqueta={t('contratos.subida')} ayuda={t('contratos.subidaAyuda')} defaultValue={r.valores?.subida ?? '0'} error={r.errores?.subida} />
        </div>}
      </Formulario>
    </Dialogo>
  )
}
