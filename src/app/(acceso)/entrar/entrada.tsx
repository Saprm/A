'use client'
import { useState, type FormEvent } from 'react'
import { Girando } from '@/componentes/movimiento'
import { Aviso, Boton, Campo } from '@/componentes/ui'
import { accesoCliente } from '@/modulos/sesion/cliente'
import { t } from '@/textos'

export function Entrada() {
  const [paso, setPaso] = useState<'clave' | 'codigo' | 'reserva'>('clave')
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = new FormData(e.currentTarget)
    const de = (k: string) => String(d.get(k) ?? '').trim()
    setError('')
    setOcupado(true)
    try {
      const r = paso === 'clave'
        ? await accesoCliente.signIn.email({ email: de('email'), password: String(d.get('clave')) })
        : paso === 'codigo'
          ? await accesoCliente.twoFactor.verifyTotp({ code: de('codigo').replace(/\s/g, '') })
          : await accesoCliente.twoFactor.verifyBackupCode({ code: de('codigo') })
      if (r.error) {
        setError(r.error.status === 429 ? t('errores.intentos') : r.error.status >= 500 ? t('errores.conexion') : t(paso === 'clave' ? 'errores.acceso' : 'errores.codigo'))
      } else if (r.data && 'twoFactorRedirect' in r.data && r.data.twoFactorRedirect) {
        setPaso('codigo')
      } else {
        // Recarga completa, para que no quede en memoria nada de la sesión anterior
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.href = '/'
        return
      }
    } catch {
      setError(t('errores.conexion'))
    }
    setOcupado(false)
  }

  const esClave = paso === 'clave'
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">{t(esClave ? 'entrar.titulo' : 'entrar.dosPasos')}</h1>
      {!esClave && <p className="mt-2 text-suave">{t(paso === 'codigo' ? 'entrar.dosPasosTexto' : 'entrar.reservaTexto')}</p>}
      <form key={paso} onSubmit={enviar} className="entrada mt-6 flex flex-col gap-5">
        {esClave
          ? <>
              <Campo nombre="email" etiqueta={t('entrar.email')} type="email" autoComplete="username" required autoFocus />
              <Campo nombre="clave" etiqueta={t('entrar.clave')} type="password" autoComplete="current-password" required />
            </>
          : <Campo nombre="codigo" etiqueta={t(paso === 'codigo' ? 'entrar.codigo' : 'entrar.reserva')} inputMode={paso === 'codigo' ? 'numeric' : 'text'} autoComplete="one-time-code" required autoFocus />}
        {error && <Aviso tono="error">{error}</Aviso>}
        <Boton type="submit" tono="principal" disabled={ocupado}>{ocupado && <Girando />}{t(ocupado ? 'entrar.entrando' : esClave ? 'entrar.boton' : 'entrar.comprobar')}</Boton>
        {!esClave && <Boton tono="discreto" onClick={() => { setError(''); setPaso(paso === 'codigo' ? 'reserva' : 'codigo') }}>{t(paso === 'codigo' ? 'entrar.usarReserva' : 'entrar.usarApp')}</Boton>}
      </form>
      {esClave && <p className="mt-6 text-sm text-suave">{t('entrar.olvidada')}</p>}
    </>
  )
}
