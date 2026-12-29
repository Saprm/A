'use client'
import { useEffect } from 'react'

/** Al volver a entrar se abre la última empresa usada. */
export function RecordarEmpresa({ id }: { id: string }) {
  useEffect(() => { document.cookie = `ultima_empresa=${id}; path=/; max-age=31536000; samesite=lax` }, [id])
  return null
}
