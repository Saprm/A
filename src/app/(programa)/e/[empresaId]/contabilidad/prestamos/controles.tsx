'use client'
import { ArrowLeftRight, Landmark, Pencil, Percent, Undo2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { Confirmar } from '@/componentes/confirmar'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario, type Accion, type Resultado } from '@/componentes/formulario'
import { Boton, Campo } from '@/componentes/ui'
import { MOVIMIENTOS } from '@/modulos/prestamos/esquema'
import { t } from '@/textos'
import { deshacer, deshacerUno, eliminar, mover, pagar, pasar, renombrar, revisar } from './acciones'

type Suyo = { empresaId: string; id: string }
function EnDialogo({ titulo, texto, boton, accion, disparador, children }: { titulo: string; texto?: string; boton: string; accion: Accion; disparador: ReactNode; children: (r: Resultado) => ReactNode }) {
  const [abierto, setAbierto] = useState(false)
  return <Dialogo titulo={titulo} descripcion={texto} abierto={abierto} alCambiar={setAbierto} disparador={disparador}><Formulario accion={accion} boton={boton} alTerminar={() => setAbierto(false)}>{children}</Formulario></Dialogo>
}

export const Pagar = ({ empresaId, id, numero, fecha, hoy, capital, interes }: Suyo & { numero: number; fecha: string; hoy: string; capital: string; interes: string }) => (
  <EnDialogo titulo={t('prestamos.pagarTitulo', { n: numero })} texto={t('prestamos.pagarTexto')} boton={t('prestamos.apuntarCuota')} accion={pagar.bind(null, empresaId, id)} disparador={<Boton tono="principal"><Landmark size={16} aria-hidden />{t('prestamos.pagar')}</Boton>}>{(r) => {
    const v = r.valores ?? { capital, interes, fecha }
    return <div className="grid gap-4 sm:grid-cols-2"><Campo nombre="capital" etiqueta={t('prestamos.capital')} inputMode="decimal" autoComplete="off" defaultValue={v.capital} error={r.errores?.capital} /><Campo nombre="interes" etiqueta={t('prestamos.intereses')} inputMode="decimal" autoComplete="off" defaultValue={v.interes} error={r.errores?.interes} /><Campo nombre="fecha" className="sm:col-span-2" etiqueta={t('prestamos.pagarFecha')} type="date" max={hoy} defaultValue={v.fecha} error={r.errores?.fecha} /></div>
  }}</EnDialogo>
)
export const Revisar = ({ empresaId, id, desde }: Suyo & { desde: string }) => (
  <EnDialogo titulo={t('prestamos.revisar')} texto={t('prestamos.revisarTexto')} boton={t('comun.guardar')} accion={revisar.bind(null, empresaId, id)} disparador={<Boton><Percent size={16} aria-hidden />{t('prestamos.revisar')}</Boton>}>{(r) => <><Campo nombre="tipoInteres" etiqueta={t('prestamos.nuevoTipo')} inputMode="decimal" autoComplete="off" defaultValue={r.valores?.tipoInteres} error={r.errores?.tipoInteres} /><Campo nombre="desde" etiqueta={t('prestamos.desde')} type="date" defaultValue={r.valores?.desde ?? desde} error={r.errores?.desde} /></>}</EnDialogo>
)
export const Mover = ({ empresaId, id, hoy }: Suyo & { hoy: string }) => (
  <EnDialogo titulo={t('prestamos.movimiento')} boton={t('comun.guardar')} accion={mover.bind(null, empresaId, id)} disparador={<Boton tono="principal"><ArrowLeftRight size={16} aria-hidden />{t('prestamos.movimiento')}</Boton>}>{(r) => <><Campo nombre="que" etiqueta={t('prestamos.que')} defaultValue={r.valores?.que}>{MOVIMIENTOS.map((x) => <option key={x} value={x}>{t(`prestamos.que_${x}`)}</option>)}</Campo><div className="grid gap-4 sm:grid-cols-2"><Campo nombre="importe" etiqueta={t('cobros.importe')} inputMode="decimal" autoComplete="off" defaultValue={r.valores?.importe} error={r.errores?.importe} /><Campo nombre="fecha" etiqueta={t('contabilidad.fecha')} type="date" max={hoy} defaultValue={r.valores?.fecha ?? hoy} error={r.errores?.fecha} /></div></>}</EnDialogo>
)
export const Renombrar = ({ empresaId, id, nombre }: Suyo & { nombre: string }) => (
  <EnDialogo titulo={t('prestamos.cambiarNombre')} boton={t('comun.guardar')} accion={renombrar.bind(null, empresaId, id)} disparador={<Boton><Pencil size={16} aria-hidden />{t('prestamos.cambiarNombre')}</Boton>}>{(r) => <Campo nombre="nombre" etiqueta={t('prestamos.nombre')} autoComplete="off" defaultValue={r.valores?.nombre ?? nombre} error={r.errores?.nombre} />}</EnDialogo>
)
export const Deshacer = ({ empresaId, id }: Suyo) => <Confirmar tranquilo boton={t('prestamos.deshacerCuota')} titulo={t('prestamos.deshacerCuotaTitulo')} texto={t('prestamos.deshacerCuotaTexto')} confirmar={t('prestamos.deshacerCuota')} accion={() => deshacer(empresaId, id)} disparador={<Boton><Undo2 size={16} aria-hidden />{t('prestamos.deshacerCuota')}</Boton>} />
export const DeshacerUno = ({ empresaId, id, asientoId, que }: Suyo & { asientoId: string; que: string }) => <Confirmar boton={t('prestamos.deshacerMovimiento')} etiqueta={`${t('prestamos.deshacerMovimiento')}: ${que}`} titulo={t('prestamos.deshacerMovimientoTitulo')} texto={t('prestamos.deshacerMovimientoTexto')} confirmar={t('prestamos.deshacerMovimiento')} accion={() => deshacerUno(empresaId, id, asientoId)} icono={<Undo2 size={15} aria-hidden />} />
export const Pasar = ({ empresaId, id, importe }: Suyo & { importe: string }) => <Confirmar tranquilo boton={t('prestamos.pasar')} titulo={t('prestamos.pasarTitulo', { importe })} texto={t('prestamos.pasarTexto')} confirmar={t('prestamos.pasar')} accion={() => pasar(empresaId, id)} disparador={<Boton>{t('prestamos.pasar')}</Boton>} />
export function Eliminar({ empresaId, id, nombre }: Suyo & { nombre: string }) {
  const router = useRouter()
  return <Confirmar boton={t('prestamos.eliminar')} titulo={t('prestamos.eliminarTitulo', { nombre })} texto={t('prestamos.eliminarTexto')} confirmar={t('prestamos.eliminar')} accion={() => eliminar(empresaId, id)} alTerminar={() => router.push(`/e/${empresaId}/contabilidad/prestamos`)} />
}
