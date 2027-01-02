'use client'
import { ListChecks, LogOut, Undo2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Confirmar } from '@/componentes/confirmar'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario } from '@/componentes/formulario'
import { Boton, Campo } from '@/componentes/ui'
import { useValores } from '@/componentes/valores'
import { t } from '@/textos'
import { apuntar, deshacer, eliminar, vender, volver } from './acciones'

type Suyo = { empresaId: string; id: string }

export const Apuntar = ({ empresaId, id, hasta, lineas }: { empresaId: string; id?: string; hasta: string; lineas: [nombre: string, importe: string][] }) => (
  <Confirmar tranquilo boton={t('activos.apuntar')} titulo={t('activos.apuntarTitulo')} texto={t('activos.apuntarTexto')} confirmar={t('activos.apuntar')} accion={() => apuntar(empresaId, hasta, id)} disparador={<Boton tono="principal"><ListChecks size={16} aria-hidden />{t('activos.apuntar')}</Boton>}>
    <ul className="mb-5 max-h-64 divide-y divide-linea overflow-y-auto rounded-xl bg-fondo px-4">{lineas.map(([nombre, importe]) => <li key={nombre} className="flex justify-between gap-4 py-2"><span className="min-w-0 break-words">{nombre}</span><span className="font-medium whitespace-nowrap tabular-nums">{importe}</span></li>)}</ul>
  </Confirmar>
)
export const Deshacer = ({ empresaId, id }: Suyo) => <Confirmar tranquilo boton={t('activos.deshacer')} titulo={t('activos.deshacerTitulo')} texto={t('activos.deshacerTexto')} confirmar={t('activos.deshacer')} accion={() => deshacer(empresaId, id)} disparador={<Boton><Undo2 size={16} aria-hidden />{t('activos.deshacer')}</Boton>} />
export const Volver = ({ empresaId, id }: Suyo) => <Confirmar tranquilo boton={t('activos.deshacerBaja')} titulo={t('activos.deshacerBajaTitulo')} texto={t('activos.deshacerBajaTexto')} confirmar={t('activos.deshacerBaja')} accion={() => volver(empresaId, id)} disparador={<Boton><Undo2 size={16} aria-hidden />{t('activos.deshacerBaja')}</Boton>} />
export function Eliminar({ empresaId, id }: Suyo) {
  const router = useRouter()
  return <Confirmar boton={t('activos.eliminar')} titulo={t('activos.eliminarTitulo')} texto={t('activos.eliminarTexto')} confirmar={t('activos.eliminar')} accion={() => eliminar(empresaId, id)} alTerminar={() => router.push(`/e/${empresaId}/contabilidad/activos`)} />
}

export function Vender({ empresaId, id, hoy, facturas }: Suyo & { hoy: string; facturas: { id: string; texto: string; base: string; fecha: string }[] }) {
  const [abierto, setAbierto] = useState(false), { v, setV, alCambiar } = useValores({ motivo: 'venta', fecha: hoy, precio: '', donde: 'banco' })
  // Al elegir la factura, su importe y su fecha ya se saben. Se cambia la clave para pintarlos otra vez
  const [n, setN] = useState(0)
  return (
    <Dialogo titulo={t('activos.venderTitulo')} descripcion={t('activos.venderTexto')} abierto={abierto} alCambiar={setAbierto} disparador={<Boton><LogOut size={16} aria-hidden />{t('activos.vender')}</Boton>}>
      <div onChange={(e) => { alCambiar(e); const f = facturas.find((x) => x.id === (e.target as HTMLInputElement).value); if (f) { setV((a) => ({ ...a, precio: f.base, fecha: f.fecha })); setN(n + 1) } }}>
        <Formulario accion={vender.bind(null, empresaId, id)} boton={t('activos.confirmarBaja')} alTerminar={() => setAbierto(false)}>{(r) => <>
          <Campo nombre="motivo" etiqueta={t('activos.motivo')} defaultValue={v.motivo}><option value="venta">{t('activos.venta')}</option><option value="baja">{t('activos.baja')}</option></Campo>
          {v.motivo === 'venta' && <Campo nombre="donde" etiqueta={t('activos.donde')} ayuda={t('activos.dondeAyuda')} defaultValue={v.donde} error={r.errores?.donde}><option value="banco">{t('activos.enBanco')}</option><option value="caja">{t('activos.enCaja')}</option>{facturas.map((x) => <option key={x.id} value={x.id}>{x.texto}</option>)}</Campo>}
          <div key={n} className="grid gap-4 sm:grid-cols-2">{v.motivo === 'venta' && <Campo nombre="precio" etiqueta={t('activos.precio')} inputMode="decimal" autoComplete="off" defaultValue={v.precio} error={r.errores?.precio} />}
            <Campo nombre="fecha" etiqueta={t('activos.fechaBaja')} type="date" max={hoy} defaultValue={v.fecha} error={r.errores?.fecha} /></div>
        </>}</Formulario>
      </div>
    </Dialogo>
  )
}
