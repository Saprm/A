'use client'
import { useState, useTransition } from 'react'
import { Boton } from '@/componentes/ui'
import { t } from '@/textos'
import { recuperar } from './acciones'

export function Recuperar({ id, nombre }: { id: string; nombre: string }) {
  const [pendiente, empezar] = useTransition()
  const [fallo, setFallo] = useState(false)
  return (
    <>
      {fallo && <span role="alert" className="text-sm text-error">{t('comun.errorInesperado')}</span>}
      <Boton disabled={pendiente} aria-label={`${t('empresas.recuperar')}: ${nombre}`} onClick={() => empezar(async () => { try { await recuperar(id) } catch { setFallo(true) } })}>{t('empresas.recuperar')}</Boton>
    </>
  )
}
