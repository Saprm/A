import { cva, type VariantProps } from 'class-variance-authority'
import { clsx, type ClassValue } from 'clsx'
import { CircleCheck } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { twMerge } from 'tailwind-merge'
import { marca } from '@/config/marca'
import { t } from '@/textos'

export const cx = (...c: ClassValue[]) => twMerge(clsx(c))

export const estiloBoton = cva(
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-full px-5 py-2 font-semibold pulsable disabled:opacity-60',
  {
    variants: {
      tono: {
        principal: 'bg-principal text-sobre-principal hover:bg-principal/90 hover:shadow-lg hover:shadow-principal/25',
        normal: 'border border-linea bg-panel text-texto hover:bg-tinte',
        peligro: 'border border-error/50 bg-panel text-error hover:bg-error-fondo',
        discreto: 'text-principal hover:bg-tinte',
      },
    },
    defaultVariants: { tono: 'normal' },
  },
)

export function Boton({ tono, className, type = 'button', ...p }: ComponentProps<'button'> & VariantProps<typeof estiloBoton>) {
  return <button type={type} className={cx(estiloBoton({ tono }), className)} {...p} />
}

export function Panel({ className, ...p }: ComponentProps<'section'>) {
  return <section className={cx('min-w-0 rounded-panel bg-panel p-5 sm:p-6', className)} {...p} />
}

export const estiloEntrada = 'block min-h-10 w-full rounded-xl border border-control bg-panel px-3.5 py-2 text-texto transition-[border-color,box-shadow] duration-200 hover:border-principal focus:border-principal focus:shadow-[0_0_0_4px_var(--tinte)] aria-invalid:border-2 aria-invalid:border-error'

type PropsCampo = { nombre: string; etiqueta: string; ayuda?: string; error?: string; opcional?: boolean; className?: string; children?: ReactNode }

/** Etiqueta, control, ayuda y error, unidos también para lectores de pantalla. */
export function Campo({ nombre, id = nombre, etiqueta, ayuda, error, opcional, className, children, ...p }: PropsCampo & Omit<ComponentProps<'input'>, 'name' | 'children' | 'onChange'> & { /** Solo hace falta si en la misma página hay otro campo con ese nombre. */ id?: string; onChange?: (e: { target: { value: string } }) => void }) {
  const describe = [ayuda && `${id}-ayuda`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  const comunes = { id, name: nombre, 'aria-invalid': error ? true : undefined, 'aria-describedby': describe }
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block font-medium">
        {etiqueta}{opcional && <span className="font-normal text-suave"> ({t('comun.opcional')})</span>}
      </label>
      {children
        ? <select {...comunes} defaultValue={p.defaultValue as string} required={p.required} onChange={p.onChange as ComponentProps<'select'>['onChange']} className={estiloEntrada}>{children}</select>
        : <input {...comunes} {...p} className={estiloEntrada} />}
      {ayuda && <p id={`${id}-ayuda`} className="mt-1.5 text-sm text-suave">{ayuda}</p>}
      {error && <p id={`${id}-error`} className="mt-1.5 animate-temblar text-sm font-medium text-error">{error}</p>}
    </div>
  )
}

export function AreaTexto({ nombre, etiqueta, error, ...p }: { nombre: string; etiqueta: string; error?: string } & Omit<ComponentProps<'textarea'>, 'name'>) {
  return (
    <div>
      <label htmlFor={nombre} className="mb-1.5 block font-medium">{etiqueta}</label>
      <textarea id={nombre} name={nombre} aria-invalid={error ? true : undefined} aria-describedby={error && `${nombre}-error`} className={estiloEntrada} {...p} />
      {error && <p id={`${nombre}-error`} className="mt-1.5 animate-temblar text-sm font-medium text-error">{error}</p>}
    </div>
  )
}

const tonosAviso = { correcto: 'bg-correcto-fondo text-correcto', aviso: 'bg-aviso-fondo text-aviso', error: 'bg-error-fondo text-error' }

export function Aviso({ tono, children, className }: { tono: keyof typeof tonosAviso; children: ReactNode; className?: string }) {
  return (
    <p role={tono === 'error' ? 'alert' : 'status'} className={cx('flex items-start gap-2.5 rounded-xl px-4 py-3 font-medium', tono === 'error' ? 'animate-temblar' : 'animate-aparecer', tonosAviso[tono], className)}>
      {tono === 'correcto' && <CircleCheck size={17} className="mt-0.5 shrink-0 animate-brotar" aria-hidden />}<span className="min-w-0">{children}</span>
    </p>
  )
}

export function Pildora({ tono, children }: { tono: keyof typeof tonosAviso | 'neutro'; children: ReactNode }) {
  return <span className={cx('inline-block rounded-full px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap', tono === 'neutro' ? 'bg-tinte text-principal' : tonosAviso[tono])}>{children}</span>
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-2 text-2xl font-bold tracking-tight text-principal', className)}>
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden="true"><path d={marca.logo} /></svg>
      {marca.nombre}
    </span>
  )
}

export const estiloTitulo = 'text-2xl font-semibold tracking-tight sm:text-3xl'
