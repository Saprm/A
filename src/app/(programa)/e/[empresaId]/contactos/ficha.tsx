'use client'
import { FileUp, MapPin, Paperclip, Pencil, RotateCcw, Trash2, UserRoundPlus } from 'lucide-react'
import { useState, useTransition, type ReactNode } from 'react'
import { Confirmar } from '@/componentes/confirmar'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario, type Accion, type Resultado } from '@/componentes/formulario'
import { Girando } from '@/componentes/movimiento'
import { Aviso, Boton, Campo, Panel, Pildora } from '@/componentes/ui'
import { PAISES } from '@/modulos/paises'
import { t } from '@/textos'
import { archivo, direccion, papeleraArchivo, persona, quitar, vies } from './ficha-acciones'

type Suyo = { empresaId: string; contactoId: string; cambia: boolean }
const redondo = 'grid size-9 shrink-0 place-items-center rounded-full text-suave pulsable hover:bg-tinte hover:text-principal'

/** Un formulario en su propia ventana, que se cierra al guardar. */
function Ventana({ titulo, disparador, accion, quitarlo, children }: { titulo: string; disparador: ReactNode; accion: Accion; quitarlo?: ReactNode; children: (r: Resultado) => ReactNode }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <Dialogo titulo={titulo} abierto={abierto} alCambiar={setAbierto} disparador={disparador}>
      <Formulario accion={accion} boton={t('ficha.guardar')} alTerminar={() => setAbierto(false)}>{children}</Formulario>
      {quitarlo && <div className="mt-3">{quitarlo}</div>}
    </Dialogo>
  )
}

function Bloque({ titulo, texto, vacio, children }: { titulo: string; texto: string; vacio: boolean; children: ReactNode }) {
  return <Panel><h2 className="text-lg font-semibold">{titulo}</h2>{vacio && <p className="mt-0.5 text-sm text-suave">{texto}</p>}{children}</Panel>
}

export type Persona = { id: string; nombre: string; cargo: string | null; email: string | null; telefono: string | null; recibe: boolean }
export function Personas({ empresaId, contactoId, cambia, lista }: Suyo & { lista: Persona[] }) {
  const ventana = (p: Persona | null, disparador: ReactNode) => (
    <Ventana titulo={p ? t('ficha.editar', { nombre: p.nombre }) : t('ficha.anadirPersona')} disparador={disparador} accion={persona.bind(null, empresaId, contactoId, p?.id ?? null)}
      quitarlo={p && <Confirmar boton={t('ficha.quitar')} etiqueta={t('ficha.quitarDe', { nombre: p.nombre })} titulo={t('ficha.quitarPersonaTitulo', { nombre: p.nombre })} texto={t('ficha.quitarTexto')} confirmar={t('ficha.quitar')} accion={() => quitar(empresaId, contactoId, 'persona', p.id)} />}>
      {(r) => {
        const v = r.valores ?? { nombre: p?.nombre ?? '', cargo: p?.cargo ?? '', email: p?.email ?? '', telefono: p?.telefono ?? '', recibe: p?.recibe ? 'on' : '' }
        const campo = (n: 'nombre' | 'cargo' | 'email' | 'telefono') => ({ nombre: n, id: `suyo-${n}`, defaultValue: v[n], error: r.errores?.[n], autoComplete: 'off' })
        return <>
          <div className="grid gap-4 sm:grid-cols-2"><Campo {...campo('nombre')} etiqueta={t('ficha.nombre')} required /><Campo {...campo('cargo')} etiqueta={t('ficha.cargo')} opcional /><Campo {...campo('email')} etiqueta={t('empresa.email')} type="email" opcional /><Campo {...campo('telefono')} etiqueta={t('empresa.telefono')} type="tel" opcional /></div>
          <label className="flex min-h-9 items-center gap-2.5"><input type="checkbox" name="recibe" defaultChecked={v.recibe === 'on'} className="size-5 accent-principal" />{t('ficha.recibe')}</label>
        </>
      }}
    </Ventana>
  )
  return (
    <Bloque titulo={t('ficha.personas')} texto={cambia ? t('ficha.personasTexto') : t('ficha.sinPersonas')} vacio={!lista.length}>
      <ul className="divide-y divide-linea">{lista.map((p) => (
        <li key={p.id} className="flex items-start gap-3 py-2.5"><span className="min-w-0 flex-1"><span className="font-medium">{p.nombre}</span>{p.cargo && <span className="text-suave">, {p.cargo}</span>}
          <span className="block text-sm break-words text-suave">{p.email && <a href={`mailto:${p.email}`} className="hover:text-principal hover:underline">{p.email}</a>}{p.email && p.telefono && <br />}{p.telefono && <a href={`tel:${p.telefono.replace(/[^\d+]/g, '')}`} className="hover:text-principal hover:underline">{p.telefono}</a>}</span>
          {p.recibe && <span className="mt-1 block"><Pildora tono="neutro">{t('ficha.recibeCorto')}</Pildora></span>}</span>
          {cambia && ventana(p, <button type="button" aria-label={t('ficha.editar', { nombre: p.nombre })} className={redondo}><Pencil size={15} aria-hidden /></button>)}</li>
      ))}</ul>
      {cambia && <div className="mt-3">{ventana(null, <Boton><UserRoundPlus size={16} aria-hidden />{t('ficha.anadirPersona')}</Boton>)}</div>}
    </Bloque>
  )
}

export type Direccion = { id: string; nombre: string; linea: string; direccion: string; codigoPostal: string | null; municipio: string; provincia: string | null; pais: string }
export function Direcciones({ empresaId, contactoId, cambia, lista, pais }: Suyo & { lista: Direccion[]; pais: string }) {
  const ventana = (d: Direccion | null, disparador: ReactNode) => (
    <Ventana titulo={d ? t('ficha.editar', { nombre: d.nombre }) : t('ficha.anadirDireccion')} disparador={disparador} accion={direccion.bind(null, empresaId, contactoId, d?.id ?? null)}
      quitarlo={d && <Confirmar boton={t('ficha.quitar')} etiqueta={t('ficha.quitarDe', { nombre: d.nombre })} titulo={t('ficha.quitarDireccionTitulo', { nombre: d.nombre })} texto={t('ficha.quitarDireccionTexto')} confirmar={t('ficha.quitar')} accion={() => quitar(empresaId, contactoId, 'direccion', d.id)} />}>
      {(r) => {
        const v = r.valores ?? { nombre: d?.nombre ?? '', direccion: d?.direccion ?? '', codigoPostal: d?.codigoPostal ?? '', municipio: d?.municipio ?? '', provincia: d?.provincia ?? '', pais: d?.pais ?? pais }
        const campo = (n: 'nombre' | 'direccion' | 'codigoPostal' | 'municipio' | 'provincia' | 'pais') => ({ nombre: n, id: `suyo-${n}`, defaultValue: v[n], error: r.errores?.[n], autoComplete: 'off' })
        return <div className="grid gap-4 sm:grid-cols-2">
          <Campo {...campo('nombre')} etiqueta={t('ficha.nombreDireccion')} ayuda={t('ficha.nombreDireccionAyuda')} required className="sm:col-span-2" /><Campo {...campo('direccion')} etiqueta={t('empresa.direccion')} required className="sm:col-span-2" />
          <Campo {...campo('codigoPostal')} etiqueta={t('empresa.codigoPostal')} opcional /><Campo {...campo('municipio')} etiqueta={t('empresa.municipio')} required /><Campo {...campo('provincia')} etiqueta={t('empresa.provincia')} opcional />
          <Campo {...campo('pais')} etiqueta={t('contactos.pais')}>{Object.entries(PAISES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</Campo>
        </div>
      }}
    </Ventana>
  )
  return (
    <Bloque titulo={t('ficha.direcciones')} texto={cambia ? t('ficha.direccionesTexto') : t('ficha.sinDirecciones')} vacio={!lista.length}>
      <ul className="divide-y divide-linea">{lista.map((d) => <li key={d.id} className="flex items-start gap-3 py-2.5"><span className="min-w-0 flex-1"><span className="block font-medium">{d.nombre}</span><span className="block text-sm break-words text-suave">{d.linea}</span></span>{cambia && ventana(d, <button type="button" aria-label={t('ficha.editar', { nombre: d.nombre })} className={redondo}><Pencil size={15} aria-hidden /></button>)}</li>)}</ul>
      {cambia && <div className="mt-3">{ventana(null, <Boton><MapPin size={16} aria-hidden />{t('ficha.anadirDireccion')}</Boton>)}</div>}
    </Bloque>
  )
}

export type Archivo = { id: string; nombre: string; detalle: string; papelera: boolean }
export function Archivos({ empresaId, contactoId, cambia, lista, prueba }: Suyo & { lista: Archivo[]; prueba: boolean }) {
  const [abierto, setAbierto] = useState(false)
  const [pendiente, empezar] = useTransition()
  const [error, setError] = useState('')
  const mover = (id: string, dentro: boolean) => empezar(async () => setError((await papeleraArchivo(empresaId, contactoId, id, dentro)).mensaje ?? ''))
  const uno = (a: Archivo) => (
    <li key={a.id} className="flex items-center gap-3 py-2"><Paperclip size={16} className="shrink-0 text-suave" aria-hidden />
      <span className="min-w-0 flex-1">{a.papelera ? <span className="block truncate text-suave">{a.nombre}</span> : <a href={`/e/${empresaId}/contactos/${contactoId}/archivos/${a.id}`} download className="block truncate font-medium hover:text-principal hover:underline">{a.nombre}</a>}<span className="text-sm text-suave">{a.detalle}</span></span>
      {cambia && <button type="button" disabled={pendiente} onClick={() => mover(a.id, !a.papelera)} aria-label={t(a.papelera ? 'ficha.recuperar' : 'ficha.archivoPapelera', { nombre: a.nombre })} title={t(a.papelera ? 'comun.recuperar' : 'comun.eliminar')} className={redondo}>{a.papelera ? <RotateCcw size={15} aria-hidden /> : <Trash2 size={15} aria-hidden />}</button>}</li>
  )
  const tirados = lista.filter((a) => a.papelera)
  return (
    <Bloque titulo={t('ficha.archivos')} texto={t('ficha.sinArchivos')} vacio={!lista.length}>
      <ul className="divide-y divide-linea">{lista.filter((a) => !a.papelera).map(uno)}</ul>
      {error && <Aviso tono="error" className="mt-3">{error}</Aviso>}
      {cambia && <div className="mt-3"><Dialogo titulo={t('ficha.anadirArchivo')} descripcion={prueba ? t('ficha.archivosPrueba') : undefined} abierto={abierto} alCambiar={setAbierto} disparador={<Boton><FileUp size={16} aria-hidden />{t('ficha.anadirArchivo')}</Boton>}>
        <Formulario accion={archivo.bind(null, empresaId, contactoId)} boton={t('ficha.subir')} enviando={t('ficha.subiendo')} alTerminar={() => setAbierto(false)}>{(r) => <Campo nombre="archivo" etiqueta={t('ficha.elegir')} ayuda={t('ficha.archivoAyuda')} type="file" error={r.errores?.archivo} />}</Formulario>
      </Dialogo></div>}
      {tirados.length > 0 && <details className="mt-3 text-sm"><summary className="cursor-pointer rounded text-suave hover:text-texto">{t('ficha.enPapelera')} ({tirados.length})</summary><ul className="mt-1 divide-y divide-linea">{tirados.map(uno)}</ul></details>}
    </Bloque>
  )
}

export function Vies({ empresaId, contactoId, cambia, valido, nombre, fecha, cambiado }: Suyo & { valido: boolean | null; nombre: string | null; fecha: string | null; /** El NIF ya no es el que se comprobó. */ cambiado: boolean }) {
  const [pendiente, empezar] = useTransition()
  const [error, setError] = useState('')
  const sabe = valido !== null && !cambiado
  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">{t('vies.titulo')}</h2>{sabe && <Pildora tono={valido ? 'correcto' : 'error'}>{t(valido ? 'vies.valido' : 'vies.noValido')}</Pildora>}</div>
      <p className="mt-1 text-sm text-suave">{sabe ? [nombre && t('vies.aNombre', { nombre }), t('vies.cuando', { fecha: fecha! }), !valido && t('vies.consejo')].filter(Boolean).join(' ') : `${cambiado ? `${t('vies.cambiado')} ` : ''}${t('vies.texto')}`}</p>
      {error && <Aviso tono="error" className="mt-3">{error}</Aviso>}
      {cambia && <Boton className="mt-3" disabled={pendiente} onClick={() => empezar(async () => setError((await vies(empresaId, contactoId)).mensaje ?? ''))}>{pendiente && <Girando />}{t(pendiente ? 'vies.comprobando' : sabe ? 'vies.otraVez' : 'vies.comprobar')}</Boton>}
    </Panel>
  )
}
