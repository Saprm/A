'use client'
import { UserPlus } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { Confirmar } from '@/componentes/confirmar'
import { Copiar } from '@/componentes/copiar'
import { Dialogo } from '@/componentes/dialogo'
import { Formulario } from '@/componentes/formulario'
import { Boton, Campo, cx, estiloEntrada } from '@/componentes/ui'
import { ROLES, type Rol } from '@/modulos/empresas/tipos'
import { t } from '@/textos'
import { anadir, cambiar, quitar, type ResultadoAlta } from './acciones'

export function Anadir({ empresaId }: { empresaId: string }) {
  const [abierto, setAbierto] = useState(false)
  const [alta, setAlta] = useState<ResultadoAlta['alta']>()
  const router = useRouter()
  const cerrar = (a: boolean) => { setAbierto(a); if (!a) { setAlta(undefined); router.refresh() } }
  return (
    <Dialogo titulo={alta?.clave ? t('usuarios.claveTitulo', { nombre: alta.nombre }) : t('usuarios.anadir')} abierto={abierto} alCambiar={cerrar}
      disparador={<Boton tono="principal"><UserPlus size={18} aria-hidden />{t('usuarios.anadir')}</Boton>}>
      {alta ? (
        <div className="flex flex-col gap-4">
          <p>{alta.clave ? t('usuarios.claveTexto') : t('usuarios.conocida', { nombre: alta.nombre })}</p>
          {alta.clave && <Copiar texto={alta.clave} />}
          <Boton tono="principal" onClick={() => cerrar(false)}>{t(alta.clave ? 'usuarios.entendido' : 'comun.cerrar')}</Boton>
        </div>
      ) : (
        <Formulario boton={t('usuarios.botonAnadir')} enviando={t('usuarios.anadiendo')} accion={async (previo, datos) => {
          const r = await anadir(empresaId, previo, datos)
          if (r.alta) setAlta(r.alta)
          return r
        }}>
          {({ errores: e = {}, valores: v = {} }) => (
            <>
              <Campo nombre="nombre" etiqueta={t('usuarios.nombre')} defaultValue={v.nombre} error={e.nombre} required autoComplete="off" />
              <Campo nombre="email" etiqueta={t('usuarios.email')} type="email" defaultValue={v.email} error={e.email} required autoComplete="off" />
              <ElegirRol inicial={(v.rol as Rol) ?? 'contable'} error={e.rol} />
            </>
          )}
        </Formulario>
      )}
    </Dialogo>
  )
}

function ElegirRol({ inicial, error }: { inicial: Rol; error?: string }) {
  return (
    <fieldset>
      <legend className="mb-1.5 font-medium">{t('usuarios.rol')}</legend>
      <div className="flex flex-col gap-1">
        {ROLES.map((r) => (
          <label key={r} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl px-3 py-2 transition-colors duration-200 hover:bg-tinte has-checked:bg-tinte">
            <input type="radio" name="rol" value={r} defaultChecked={r === inicial} className="mt-1 size-4 accent-principal" />
            <span><span className="block font-medium">{t(`roles.${r}`)}</span><span className="block text-sm text-suave">{t(`rolesAyuda.${r}`)}</span></span>
          </label>
        ))}
      </div>
      {error && <p className="mt-1.5 text-sm font-medium text-error">{error}</p>}
    </fieldset>
  )
}

type DePersona = { empresaId: string; id: string; nombre: string }

export function CambiarRol({ empresaId, id, nombre, rol }: DePersona & { rol: Rol }) {
  const [pendiente, empezar] = useTransition()
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string }>()
  const router = useRouter()
  return (
    <div className="flex flex-col gap-1">
      <select value={rol} disabled={pendiente} aria-label={t('usuarios.rolDe', { nombre })} className={cx(estiloEntrada, 'w-auto')}
        onChange={(e) => {
          const nuevo = e.target.value
          empezar(async () => {
            const r = await cambiar(empresaId, id, nuevo).catch(() => ({ ok: false, mensaje: t('comun.errorInesperado') }))
            setMensaje({ ok: !!r.ok, texto: r.mensaje ?? '' })
            router.refresh()
          })
        }}>
        {ROLES.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
      </select>
      <span role="status" className={cx('max-w-56 text-sm', mensaje?.ok ? 'text-correcto' : 'text-error')}>{mensaje?.texto}</span>
    </div>
  )
}

export function Quitar({ empresaId, id, nombre }: DePersona) {
  const router = useRouter()
  return (
    <Confirmar boton={t('usuarios.quitar')} etiqueta={`${t('usuarios.quitar')}: ${nombre}`} titulo={t('usuarios.confirmar', { nombre })} texto={t('usuarios.confirmarTexto')}
      confirmar={t('usuarios.quitar')} accion={() => quitar(empresaId, id)} alTerminar={() => router.refresh()} />
  )
}
