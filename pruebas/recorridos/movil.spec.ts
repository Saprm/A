import { devices, expect, test, type Locator } from '@playwright/test'
import { abrirEjemplo, accesible, entrar } from './ayudas'

// Con el dedo y con un servidor tan lento como el de la web gratuita: cada cosa, con un solo toque
const { defaultBrowserType: _, ...iphone } = devices['iPhone 13']
void _
test.use(iphone)

test('en el móvil basta un toque, aunque el servidor tarde', async ({ page: p }) => {
  const errores: string[] = []
  p.on('pageerror', (e) => errores.push(e.message))
  await entrar(p)
  await abrirEjemplo(p)
  const silueta = p.locator('main .esqueleto').first(), dialogo = p.getByRole('dialog')
  await p.waitForLoadState('networkidle')
  await p.route(/\/e\//, async (r) => { await new Promise((x) => setTimeout(x, 1500)); await r.continue().catch(() => {}) })
  let pedidas = 0
  p.on('request', (r) => { if (r.url().includes('/e/')) pedidas++ })
  /** Se nota enseguida, llega con ese único toque y no carga al servidor con otras pantallas. */
  const abrir = async (l: Locator, destino: RegExp, titulo: string | RegExp) => {
    await expect(l).toBeVisible()
    pedidas = 0
    await l.tap()
    await expect(silueta).toBeVisible({ timeout: 500 })
    await expect(p).toHaveURL(destino)
    await expect(p.getByRole('heading', { level: 1, name: titulo })).toBeVisible()
    await expect(silueta).toHaveCount(0)
    expect(pedidas).toBeLessThanOrEqual(2)
  }
  const concepto = p.getByPlaceholder('Escribe el concepto o busca un producto'), terminar = p.getByRole('button', { name: 'Dar por entregado' }).first()

  await abrir(p.getByRole('navigation', { name: 'Menú principal' }).getByRole('link', { name: 'Ventas' }), /facturas$/, 'Facturas')
  await abrir(p.getByRole('link', { name: 'Albaranes' }), /albaranes$/, 'Albaranes')
  await abrir(p.getByRole('link', { name: 'Nuevo albarán' }).first(), /nuevo$/, 'Nuevo albarán')

  await concepto.fill('Café en grano')
  await p.getByLabel('Precio', { exact: true }).fill('5')
  const sitio = await terminar.boundingBox(), campo = await concepto.boundingBox()
  await p.getByRole('combobox', { name: 'Cliente' }).fill('Bar')
  await expect(p.getByRole('option', { name: 'Buscando…' })).toBeVisible()
  await expect(p.getByRole('option', { name: 'Crear contacto nuevo' })).toHaveCount(0)
  await p.getByRole('option', { name: /Bar La Marina/ }).tap()
  // Sin esperar a que llegue el cliente ni a que se guarde
  await terminar.tap()
  await expect(dialogo.getByText('Bar La Marina SL')).toBeVisible()
  await expect(dialogo.getByText('Elegir un cliente')).toHaveCount(0)
  await p.keyboard.press('Escape')
  await expect(p.getByRole('link', { name: 'Ver PDF' })).toBeVisible()
  await expect(p.getByText('Guardado', { exact: true })).toBeVisible()
  expect(await terminar.boundingBox()).toEqual(sitio)
  expect(await concepto.boundingBox()).toEqual(campo)
  await accesible(p)
  await terminar.tap()
  await dialogo.getByRole('button', { name: 'Dar por entregado' }).tap()
  await expect(p.getByRole('heading', { level: 1, name: /^Albarán A/ })).toBeVisible()

  // Otro más, desde el menú de arriba, sin cliente: lo que falta se dice al confirmar
  await p.getByRole('button', { name: 'Nuevo', exact: true }).tap()
  await abrir(p.getByRole('menuitem', { name: 'Albarán', exact: true }), /nuevo$/, 'Nuevo albarán')
  await concepto.fill('Tazas')
  await p.getByLabel('Precio', { exact: true }).fill('3')
  await terminar.tap()
  await dialogo.getByRole('button', { name: 'Dar por entregado' }).tap()
  await expect(dialogo.getByText('Elegir un cliente')).toBeVisible()
  await expect(dialogo.getByRole('button', { name: 'Dar por entregado' })).toBeDisabled()
  await p.keyboard.press('Escape')
  await abrir(p.getByRole('navigation', { name: 'Menú principal' }).getByRole('link', { name: 'Inicio' }), /inicio$/, /^Buen/)
  expect(errores).toEqual([])
})
