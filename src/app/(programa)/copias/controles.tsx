'use client'
import { CircleCheck, HardDriveDownload } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { Copiar } from '@/componentes/copiar'
import { Formulario, type Resultado } from '@/componentes/formulario'
import { Aviso, Boton, Campo } from '@/componentes/ui'
import { t } from '@/textos'
import { claveGuardada, copiarAhora, guardarCarpeta, verClave } from './acciones'

export function CopiarAhora() {
  const [pendiente, empezar] = useTransition()
  const [r, setR] = useState<Resultado>({})
  const router = useRouter()
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Boton tono="principal" disabled={pendiente} onClick={() => empezar(async () => { setR({}); setR(await copiarAhora().catch(() => ({ mensaje: t('copias.fallo') }))); router.refresh() })}>
        <HardDriveDownload size={16} aria-hidden />{t(pendiente ? 'copias.haciendo' : 'copias.hacer')}
      </Boton>
      {r.mensaje && <Aviso tono={r.ok ? 'correcto' : 'error'}>{r.mensaje}</Aviso>}
    </div>
  )
}

export function SegundaUbicacion({ actual }: { actual: string }) {
  return (
    <>
      <h2 className="text-lg font-semibold">{t('copias.segundaTitulo')}</h2><p className="mt-1 mb-5 text-suave">{t('copias.segundaTexto')}</p>
      <Formulario accion={guardarCarpeta} boton={t('comun.guardar')}>
        {(r) => <Campo nombre="carpeta" etiqueta={t('copias.segundaCampo')} ayuda={t('copias.segundaAyuda')} defaultValue={r.valores?.carpeta ?? actual} error={r.errores?.carpeta} autoComplete="off" spellCheck={false} />}
      </Formulario>
    </>
  )
}

export function ClaveRecuperacion({ guardada }: { guardada: boolean }) {
  const [clave, setClave] = useState('')
  const [pendiente, empezar] = useTransition()
  return (
    <>
      <h2 className="text-lg font-semibold">{t('copias.claveTitulo')}</h2><p className="mt-1 mb-5 text-suave">{t('copias.claveTexto')}</p>
      {guardada && <p className="mb-5 flex items-center gap-2.5 text-correcto"><CircleCheck size={17} className="shrink-0" aria-hidden />{t('copias.claveConfirmada')}</p>}
      {clave ? (
        <div className="flex flex-col items-start gap-4">
          <Copiar texto={clave} />
          <Boton tono="principal" disabled={pendiente} onClick={() => empezar(async () => { await claveGuardada(); setClave('') })}>{t('copias.claveGuardada')}</Boton>
        </div>
      ) : (
        <Formulario boton={t('copias.claveVer')} accion={async (p, d) => { const r = await verClave(p, d); if (r.clave) setClave(r.clave); return { ok: r.ok, errores: r.errores } }}>
          {(r) => <Campo nombre="contrasena" etiqueta={t('copias.claveContrasena')} type="password" autoComplete="current-password" error={r.errores?.contrasena} required />}
        </Formulario>
      )}
    </>
  )
}
