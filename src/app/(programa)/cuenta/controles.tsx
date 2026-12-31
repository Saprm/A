'use client'
import { CircleCheck } from 'lucide-react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Copiar } from '@/componentes/copiar'
import { Formulario, type Resultado } from '@/componentes/formulario'
import { Aviso, Campo } from '@/componentes/ui'
import { accesoCliente } from '@/modulos/sesion/cliente'
import { cambiarClave } from '@/modulos/sesion/clave'
import { t } from '@/textos'
import { cambiarNombre, dibujarQr } from './acciones'

const h2 = 'text-lg font-semibold'

export function Nombre({ nombre }: { nombre: string }) {
  return (
    <>
      <h2 className={`${h2} mb-4`}>{t('cuenta.datos')}</h2>
      <Formulario accion={cambiarNombre} boton={t('comun.guardar')}>{(r) => <Campo nombre="nombre" etiqueta={t('cuenta.nombre')} autoComplete="name" defaultValue={r.valores?.nombre ?? nombre} error={r.errores?.nombre} required />}</Formulario>
    </>
  )
}

export function CambiarClave() {
  return (
    <>
      <h2 className={`${h2} mb-4`}>{t('cuenta.clave')}</h2>
      <Formulario accion={cambiarClave} boton={t('cuenta.claveBoton')}>
        {({ errores: e = {} }) => (
          <>
            <Campo nombre="actual" etiqueta={t('cuenta.claveActual')} type="password" autoComplete="current-password" error={e.actual} required />
            <Campo nombre="clave" etiqueta={t('cuenta.claveNueva')} ayuda={t('primerUso.claveAyuda')} type="password" autoComplete="new-password" error={e.clave} required />
            <Campo nombre="repetir" etiqueta={t('cuenta.claveRepetir')} type="password" autoComplete="new-password" error={e.repetir} required />
          </>
        )}
      </Formulario>
    </>
  )
}

const fallo = (estado: number | undefined, campo: string, texto: string): Resultado =>
  estado === 429 ? { mensaje: t('errores.intentos') } : { errores: { [campo]: texto } }

export function DosPasos({ activa }: { activa: boolean }) {
  const [alta, setAlta] = useState<{ uri: string; qr: string; clave: string; codigos: string[] }>()
  const [hecho, setHecho] = useState('')
  const router = useRouter()

  async function empezar(_: Resultado, d: FormData): Promise<Resultado> {
    const password = String(d.get('contrasena'))
    if (activa) {
      const r = await accesoCliente.twoFactor.disable({ password })
      if (r.error) return fallo(r.error.status, 'contrasena', t('errores.claveActual'))
      setHecho(t('cuenta.quitada'))
      router.refresh()
      return { ok: true }
    }
    const r = await accesoCliente.twoFactor.enable({ password })
    if (r.error) return fallo(r.error.status, 'contrasena', t('errores.claveActual'))
    if (!('totpURI' in r.data)) return { mensaje: t('comun.errorInesperado') }
    setHecho('')
    setAlta({ uri: r.data.totpURI, qr: await dibujarQr(r.data.totpURI), clave: new URL(r.data.totpURI).searchParams.get('secret') ?? '', codigos: r.data.backupCodes })
    return { ok: true }
  }

  async function terminar(_: Resultado, d: FormData): Promise<Resultado> {
    const r = await accesoCliente.twoFactor.verifyTotp({ code: String(d.get('codigo')).replace(/\s/g, '') })
    if (r.error) return fallo(r.error.status, 'codigo', t('errores.codigo'))
    setAlta(undefined)
    setHecho(t('cuenta.hecho'))
    router.refresh()
    return { ok: true }
  }

  return (
    <>
      <h2 className={h2}>{t('cuenta.dosPasos')}</h2><p className="mt-1 mb-5 text-suave">{t('cuenta.dosPasosTexto')}</p>
      {hecho && <Aviso tono="correcto" className="mb-5">{hecho}</Aviso>}
      {activa && !hecho && <p className="mb-5 flex items-center gap-2.5 text-correcto"><CircleCheck size={17} aria-hidden />{t('cuenta.activa')}</p>}
      {alta ? (
        <div className="flex flex-col gap-5">
          <p>{t('cuenta.escanea')}</p>
          <Image src={alta.qr} alt={t('cuenta.qr')} width={220} height={220} unoptimized className="rounded-xl" />
          <a href={alta.uri} className="inline-flex min-h-10 items-center self-start font-semibold text-principal underline sm:hidden">{t('cuenta.abrirApp')}</a>
          <div><p className="mb-2 text-suave">{t('cuenta.aMano')}</p><Copiar texto={alta.clave} /></div>
          <div><p className="mb-2">{t('cuenta.guardaReserva')}</p><Copiar texto={alta.codigos.join('  ')} /></div>
          <Formulario accion={terminar} boton={t('cuenta.terminar')}>{(r) => <Campo nombre="codigo" etiqueta={t('cuenta.escribeCodigo')} inputMode="numeric" autoComplete="one-time-code" error={r.errores?.codigo} required />}</Formulario>
        </div>
      ) : (
        <Formulario key={String(activa)} accion={empezar} boton={t(activa ? 'cuenta.desactivar' : 'cuenta.activar')}>
          {(r) => <Campo nombre="contrasena" etiqueta={t('cuenta.confirmaClave')} type="password" autoComplete="current-password" error={r.errores?.contrasena} required />}
        </Formulario>
      )}
    </>
  )
}
