import Link from '@/componentes/enlace'
import { estiloBoton, estiloTitulo, Logo } from '@/componentes/ui'
import { t } from '@/textos'

export default function NoEncontrado() {
  return (
    <main className="entrada mx-auto flex min-h-dvh max-w-lg flex-col items-start justify-center gap-4 p-6">
      <Logo /><h1 className={estiloTitulo}>{t('noEncontrado.titulo')}</h1><p className="text-suave">{t('noEncontrado.texto')}</p>
      <Link href="/" className={estiloBoton({ tono: 'principal' })}>{t('noEncontrado.boton')}</Link>
    </main>
  )
}
