'use client'
import { Building2, Check, ChevronsUpDown, House, LogOut, Moon, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings, Sun, UserRound } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { DropdownMenu } from 'radix-ui'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { accesoCliente } from '@/modulos/sesion/cliente'
import { t } from '@/textos'
import { Dialogo } from './dialogo'
import { FondoActivo, Latido, useMarcada } from './movimiento'
import { cx, estiloEntrada, Logo } from './ui'

type EmpresaMenu = { id: string; nombre: string }
type Props = {
  children: ReactNode
  usuario: { nombre: string; copias: boolean }
  demostracion: boolean
  empresas: EmpresaMenu[]
  /** Sin empresa abierta no hay menú lateral. */
  empresa?: EmpresaMenu & { administra: boolean }
  plegado: boolean
}

const recordar = (nombre: string, valor: string) => { document.cookie = `${nombre}=${valor}; path=/; max-age=31536000; samesite=lax` }
const elemento = 'flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 outline-none select-none transition-colors duration-150 data-highlighted:bg-tinte'
const redondo = 'grid size-11 shrink-0 place-items-center rounded-full border border-linea bg-panel pulsable hover:bg-tinte'

export function Armazon({ children, usuario, empresas, empresa, demostracion, plegado: inicial }: Props) {
  const [plegado, setPlegado] = useState(inicial)
  const { marcada: ruta, alPulsar } = useMarcada()
  const base = empresa && `/e/${empresa.id}`
  const menu = base
    ? [
        { href: `${base}/inicio`, activo: ruta.startsWith(`${base}/inicio`), nombre: t('menu.inicio'), Icono: House },
        ...(empresa.administra ? [{ href: `${base}/ajustes/empresa`, activo: ruta.startsWith(`${base}/ajustes`), nombre: t('menu.ajustes'), Icono: Settings }] : []),
      ]
    : []

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#contenido" className="sr-only z-50 rounded-full bg-principal px-4 py-2 text-sobre-principal focus:not-sr-only focus:fixed focus:top-3 focus:left-3">{t('comun.saltar')}</a>
      {demostracion && <p role="note" className="bg-tinte px-4 py-2 text-center text-sm">{t('demostracion.aviso')}</p>}
      <header className="flex flex-wrap items-center gap-3 px-4 pt-5 sm:px-7">
        <Link href="/" className="rounded-lg pr-2"><Logo /></Link>
        <SelectorEmpresa empresas={empresas} actual={empresa} />
        <div className="ml-auto flex items-center gap-2.5">
          <Buscador empresas={empresas} empresa={empresa} copias={usuario.copias} />
          <BotonTema />
          <MenuUsuario nombre={usuario.nombre} />
        </div>
      </header>
      <div className="flex flex-1 flex-col sm:flex-row">
        {menu.length > 0 && (
          <nav aria-label={t('menu.principal')} className={cx('relative flex shrink-0 gap-1 px-4 pt-4 transition-[width] duration-200 ease-suave sm:flex-col sm:px-2.5 sm:py-6', plegado ? 'sm:w-19' : 'sm:w-28')}>
            <FondoActivo activa={ruta} className="rounded-2xl" />
            {menu.map(({ href, activo, nombre, Icono }) => (
              <Link key={href} href={href} onClick={alPulsar(href)} data-marcada={activo || undefined} aria-current={activo ? 'page' : undefined} title={plegado ? nombre : undefined}
                className={cx('relative flex min-h-11 items-center gap-1.5 rounded-2xl px-4 py-3 text-[0.8125rem] pulsable sm:flex-col sm:px-1', activo ? 'font-semibold text-principal' : 'text-suave hover:bg-tinte')}>
                <Latido><Icono size={22} strokeWidth={1.8} aria-hidden /></Latido><span className={plegado ? 'sm:sr-only' : ''}>{nombre}</span>
              </Link>
            ))}
            <button type="button" aria-expanded={!plegado} aria-label={t(plegado ? 'menu.desplegar' : 'menu.plegar')} title={t(plegado ? 'menu.desplegar' : 'menu.plegar')}
              onClick={() => { setPlegado(!plegado); recordar('menu', plegado ? 'abierto' : 'plegado') }}
              className="mt-auto hidden min-h-11 place-items-center rounded-2xl text-suave pulsable hover:bg-tinte sm:grid">
              {plegado ? <PanelLeftOpen size={20} aria-hidden /> : <PanelLeftClose size={20} aria-hidden />}
            </button>
          </nav>
        )}
        <main id="contenido" tabIndex={-1} className={cx('mx-auto w-full max-w-6xl min-w-0 flex-1 px-4 py-6 outline-none sm:px-7', menu.length > 0 && 'sm:pl-3.5')}>{children}</main>
      </div>
    </div>
  )
}

function SelectorEmpresa({ empresas, actual }: { empresas: EmpresaMenu[]; actual?: EmpresaMenu }) {
  if (!empresas.length) return null
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger aria-label={actual ? `${t('menu.empresa')}: ${actual.nombre}` : t('menu.empresa')} className="flex min-h-11 max-w-64 min-w-0 items-center gap-2 rounded-full border border-linea bg-panel px-4 font-semibold pulsable hover:bg-tinte sm:max-w-80">
        <span className="truncate">{actual?.nombre ?? t('empresas.titulo')}</span><ChevronsUpDown size={16} className="shrink-0 text-suave" aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={8} className="z-40 max-h-96 w-80 max-w-[calc(100vw-2rem)] origin-(--radix-dropdown-menu-content-transform-origin) data-[state=closed]:animate-encoger data-[state=open]:animate-crecer overflow-y-auto rounded-2xl border border-linea bg-panel p-2 shadow-xl">
          {empresas.map((e) => (
            <DropdownMenu.Item key={e.id} asChild>
              <Link href={`/e/${e.id}/inicio`} className={elemento}>
                <span className="min-w-0 flex-1 truncate">{e.nombre}</span>{e.id === actual?.id && <Check size={18} className="text-principal" aria-hidden />}
              </Link>
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Separator className="my-2 h-px bg-linea" />
          <DropdownMenu.Item asChild><Link href="/empresas" className={elemento}><Building2 size={18} aria-hidden />{t('menu.misEmpresas')}</Link></DropdownMenu.Item>
          <DropdownMenu.Item asChild><Link href="/empresas/nueva" className={elemento}><Plus size={18} aria-hidden />{t('menu.nuevaEmpresa')}</Link></DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

function MenuUsuario({ nombre }: { nombre: string }) {
  async function salir() {
    await accesoCliente.signOut()
    // Recarga completa, para que no quede en memoria nada de la sesión anterior
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = '/entrar'
  }
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger aria-label={t('menu.usuario', { nombre })} className={cx(redondo, 'bg-principal font-semibold text-sobre-principal hover:bg-principal/90')}>
        {nombre.trim().charAt(0).toUpperCase()}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} className="z-40 w-60 origin-(--radix-dropdown-menu-content-transform-origin) data-[state=closed]:animate-encoger data-[state=open]:animate-crecer rounded-2xl border border-linea bg-panel p-2 shadow-xl">
          <DropdownMenu.Item asChild><Link href="/cuenta" className={elemento}><UserRound size={18} aria-hidden />{t('menu.cuenta')}</Link></DropdownMenu.Item>
          <DropdownMenu.Item className={elemento} onSelect={salir}><LogOut size={18} aria-hidden />{t('menu.salir')}</DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

/** La primera vez sigue al sistema. Al pulsarlo, se queda con lo elegido. */
function BotonTema() {
  const cambiar = () => {
    const raiz = document.documentElement
    const oscuro = raiz.dataset.tema ? raiz.dataset.tema === 'oscuro' : matchMedia('(prefers-color-scheme: dark)').matches
    const nuevo = oscuro ? 'claro' : 'oscuro'
    const poner = () => { raiz.dataset.tema = nuevo }
    if (document.startViewTransition) document.startViewTransition(poner)
    else poner()
    recordar('tema', nuevo)
  }
  // Se pintan las dos versiones y el CSS enseña la que toca: así no hay parpadeo al cargar
  return (
    <button type="button" onClick={cambiar} className={redondo}>
      <span className="solo-claro animate-brotar"><Moon size={19} aria-hidden /><span className="sr-only">{t('menu.temaOscuro')}</span></span>
      <span className="solo-oscuro animate-brotar"><Sun size={19} aria-hidden /><span className="sr-only">{t('menu.temaClaro')}</span></span>
    </button>
  )
}

const sinTildes = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

function Buscador({ empresas, empresa, copias }: { empresas: EmpresaMenu[]; empresa?: Props['empresa']; copias: boolean }) {
  const router = useRouter()
  const [abierto, setAbierto] = useState(false)
  const [texto, setTexto] = useState('')
  const [elegido, setElegido] = useState(0)

  const abrir = (si: boolean) => { setAbierto(si); setTexto(''); setElegido(0) }

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); abrir(true) }
    }
    addEventListener('keydown', tecla)
    return () => removeEventListener('keydown', tecla)
  }, [])

  const resultados = useMemo(() => {
    const base = empresa && `/e/${empresa.id}`
    const pantallas = [
      ...(base ? [[t('menu.inicio'), `${base}/inicio`]] : []),
      ...(base && empresa.administra ? [
        [t('ajustes.empresa'), `${base}/ajustes/empresa`], [t('ajustes.usuarios'), `${base}/ajustes/usuarios`], [t('ajustes.historial'), `${base}/ajustes/historial`],
      ] : []),
      ...(copias ? [[t('ajustes.copias'), '/copias']] : []),
      [t('menu.cuenta'), '/cuenta'], [t('empresas.titulo'), '/empresas'], [t('menu.nuevaEmpresa'), '/empresas/nueva'],
    ].map(([nombre, href]) => ({ nombre: nombre!, href: href!, grupo: t('buscador.pantallas') }))
    const otras = empresas.filter((e) => e.id !== empresa?.id).map((e) => ({ nombre: e.nombre, href: `/e/${e.id}/inicio`, grupo: t('buscador.empresas') }))
    return [...pantallas, ...otras].filter((r) => sinTildes(r.nombre).includes(sinTildes(texto.trim()))).slice(0, 12)
  }, [empresa, empresas, copias, texto])

  const ir = (href?: string) => { if (href) { abrir(false); router.push(href) } }

  return (
    <>
      <button type="button" onClick={() => abrir(true)} className="flex min-h-11 items-center gap-2.5 rounded-full border border-linea bg-panel px-3 text-suave pulsable hover:bg-tinte lg:min-w-60 lg:px-4">
        <Search size={18} aria-hidden /><span className="sr-only lg:not-sr-only">{t('buscador.abrir')}</span><kbd className="ml-auto hidden font-sans text-sm lg:block">Ctrl+K</kbd>
      </button>
      <Dialogo titulo={t('buscador.titulo')} abierto={abierto} alCambiar={abrir}>
        <input type="text" role="combobox" aria-expanded="true" aria-controls="resultados" aria-activedescendant={resultados[elegido] ? `resultado-${elegido}` : undefined} aria-label={t('buscador.campo')} placeholder={t('buscador.campo')}
          value={texto} onChange={(e) => { setTexto(e.target.value); setElegido(0) }} className={estiloEntrada}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setElegido((i) => Math.min(i + 1, resultados.length - 1)) }
            if (e.key === 'ArrowUp') { e.preventDefault(); setElegido((i) => Math.max(i - 1, 0)) }
            if (e.key === 'Enter') ir(resultados[elegido]?.href)
          }} />
        <ul id="resultados" role="listbox" aria-label={t('buscador.titulo')} className="mt-3">
          {resultados.map((r, i) => (
            <li key={r.href} id={`resultado-${i}`} role="option" aria-selected={i === elegido} onMouseEnter={() => setElegido(i)} onClick={() => ir(r.href)}
              className={cx('flex min-h-11 items-center gap-3 rounded-xl px-3 transition-colors duration-150', i === elegido && 'bg-tinte')}>
              <span className="min-w-0 flex-1 truncate">{r.nombre}</span><span className="text-sm text-suave">{r.grupo}</span>
            </li>
          ))}
        </ul>
        {!resultados.length && <p className="px-3 py-2 text-suave">{t('buscador.vacio')}</p>}
      </Dialogo>
    </>
  )
}
