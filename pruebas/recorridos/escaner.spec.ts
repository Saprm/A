import { devices, expect, test, type Page } from '@playwright/test'
import { documentos, NOSOTROS, type Documento } from '../documentos'
import { accesible, entrar } from './ayudas'

const foto = (p: Page, n: string) => p.screenshot({ path: `pruebas/resultados/fotos/f3-${n}.png`, fullPage: true, animations: 'disabled' })
const archivos = (d: Documento[]) => d.map(({ nombre, tipo, contenido }) => ({ name: nombre, mimeType: tipo, buffer: contenido }))

test('fase 3, parte 2: diez documentos, uno repetido y nada contabilizado sin confirmar', async ({ page: p, browser }) => {
  const errores: string[] = []
  p.on('pageerror', (e) => errores.push(e.message))
  // El lector cuenta por la consola cómo va, y el archivo que no vale se rechaza a propósito
  p.on('console', (m) => { if (m.type() === 'error' && !/^Estimating resolution/.test(m.text()) && !(/400/.test(m.text()) && /subir$/.test(m.location().url))) errores.push(`${m.text()} ${m.location().url}`) })
  const ajenas: string[] = []
  p.on('request', (r) => { if (!/^(http:\/\/localhost|blob:|data:)/.test(r.url())) ajenas.push(r.url()) })
  const boton = (n: string | RegExp) => p.getByRole('button', { name: n }), dialogo = p.getByRole('dialog')
  const docs = await documentos(browser), lista = p.getByRole('region', { name: 'Por revisar' }).or(p.locator('section', { has: p.getByRole('heading', { name: 'Por revisar' }) })).first()
  let base = ''

  await test.step('empresa', async () => {
    await entrar(p)
    await p.goto('/empresas/nueva')
    await p.getByLabel('Nombre fiscal').fill(NOSOTROS.nombre)
    await p.getByLabel('NIF').fill(NOSOTROS.nif)
    await boton('Crear la empresa').click()
    await expect(p).toHaveURL(/\/inicio/)
    base = p.url().replace(/\/inicio.*/, '')
    await p.getByRole('navigation', { name: 'Menú principal' }).getByRole('link', { name: 'Compras' }).click()
    await p.getByRole('navigation', { name: 'Compras' }).getByRole('link', { name: 'Escáner' }).click()
    await expect(p.getByRole('heading', { level: 1, name: 'Escáner' })).toBeVisible()
    await accesible(p)
  })

  await test.step('se suben los diez de golpe y se sigue usando el programa', async () => {
    await p.getByLabel('Elegir archivos').setInputFiles(archivos(docs))
    await expect(p.getByText('Leyendo tus documentos')).toBeVisible()
    await p.getByRole('navigation', { name: 'Compras' }).getByRole('link', { name: 'Gastos' }).click()
    await expect(p.getByRole('heading', { level: 1, name: 'Gastos' })).toBeVisible()
    await p.getByRole('navigation', { name: 'Compras' }).getByRole('link', { name: 'Escáner' }).click()
    await foto(p, '2-leyendo')
    await expect(p.getByText('Por revisar (10)')).toBeVisible({ timeout: 60_000 })
    await expect(p.getByText('Leyendo tus documentos')).toHaveCount(0, { timeout: 60_000 })
    await expect(lista.getByText('Sin leer')).toHaveCount(0)
    await accesible(p)
    await foto(p, '2-lista')
  })

  await test.step('cada uno con sus datos', async () => {
    const filas = lista.getByRole('listitem')
    for (const d of docs) {
      await filas.filter({ hasText: d.nombre }).getByRole('link').click()
      await expect(p.getByLabel(/^Número/)).toHaveValue(d.espera.numero)
      const leido = { proveedor: d.espera.proveedor, numero: await p.getByLabel(/^Número/).inputValue(), fecha: await p.getByLabel('Fecha del documento').inputValue(), total: await p.getByLabel('Total del documento').inputValue() }
      expect.soft(leido, d.nombre).toEqual(d.espera)
      await expect.soft(p.getByText(`En el documento pone ${d.espera.proveedor}, que no está`), d.nombre).toBeVisible()
      await expect.soft(p.getByText('Cuadra con el total'), d.nombre).toBeVisible()
      if (d.nombre.endsWith('.pdf')) await expect(p.locator('canvas[data-lista]').first(), d.nombre).toBeVisible()
      else if (d.nombre.endsWith('.jpg')) expect(await p.getByRole('img', { name: 'Documento original' }).evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth)), d.nombre).toBeGreaterThan(300)
      else await expect(p.getByText('Es una factura electrónica')).toBeVisible()
      await p.goBack()
      await expect(p.getByRole('heading', { level: 1, name: 'Escáner' })).toBeVisible()
    }
  })

  await test.step('nada se ha contabilizado', async () => {
    await p.goto(`${base}/contabilidad/asientos`)
    await expect(p.locator('main table tbody tr')).toHaveCount(0)
  })

  await test.step('revisar y confirmar el primero, y pasar al siguiente', async () => {
    await p.goto(`${base}/compras/escaner`)
    await lista.getByRole('link', { name: 'Energía del Centro SA' }).click()
    await accesible(p)
    await foto(p, '2-revisar')
    await boton('Confirmar').click()
    await expect(dialogo.getByText('Falta elegir el proveedor.')).toBeVisible()
    await boton('Entendido').click()
    await boton('Crear el proveedor').first().click()
    await expect(dialogo.getByLabel('NIF')).toHaveValue('A58818501')
    await dialogo.getByRole('button', { name: 'Crear el proveedor' }).click()
    await expect(dialogo).toHaveCount(0)
    await expect(p.getByRole('combobox', { name: 'Proveedor' })).toHaveValue('Energía del Centro SA')
    await expect(p.getByRole('combobox', { name: 'Tipo de gasto' })).toHaveValue(/Suministros/)
    await boton('Confirmar').click()
    await expect(p.getByText(/Gasto G\d\d-0001 confirmado/)).toBeVisible()
    await foto(p, '2-confirmado')
    await p.getByRole('link', { name: 'Revisar el siguiente (9)' }).click()
    await expect(p.getByLabel('Número de la factura')).toHaveValue('2026/041')
  })

  await test.step('el mismo archivo otra vez: avisa, y el proveedor y su cuenta ya se saben', async () => {
    await p.goto(`${base}/compras/escaner`)
    await p.getByLabel('Elegir archivos').setInputFiles([...archivos([{ ...docs[0]!, nombre: 'luz otra vez.pdf' }]), { name: 'virus.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('MZ no soy una factura') }])
    await expect(p.getByText('Solo se admiten PDF, fotos')).toBeVisible()
    const fila = lista.getByRole('listitem').filter({ hasText: 'luz otra vez.pdf' })
    await expect(fila.getByText('Ya lo subiste')).toBeVisible({ timeout: 20_000 })
    await expect(fila.getByText('Todo leído')).toBeVisible({ timeout: 20_000 })
    await foto(p, '2-repetido')
    await fila.getByRole('link').click()
    await expect(p.getByText('Este archivo ya lo has subido antes')).toBeVisible()
    await expect(p.getByRole('combobox', { name: 'Proveedor' })).toHaveValue('Energía del Centro SA')
    await boton('Confirmar').click()
    await expect(dialogo).toBeVisible()
    await boton('Entendido').click()
    await p.goto(`${base}/compras/escaner`)
    await fila.getByRole('button', { name: 'Descartar luz otra vez.pdf' }).click()
    await dialogo.getByRole('button', { name: 'Descartar' }).click()
    await expect(fila).toHaveCount(0)
  })

  await test.step('lo que no se entiende se rellena a mano', async () => {
    const hoja = await browser.newPage({ viewport: { width: 500, height: 400 } })
    await hoja.setContent('<body style="background:#789">')
    const nada = await hoja.screenshot({ type: 'png' })
    await hoja.close()
    await p.getByLabel('Elegir archivos').setInputFiles([{ name: 'borrosa.png', mimeType: 'image/png', buffer: nada }])
    await lista.getByRole('listitem').filter({ hasText: 'borrosa.png' }).filter({ hasText: 'Rellénalo a mano' }).getByRole('link').click({ timeout: 30_000 })
    await expect(p.getByText('No he podido leer este documento')).toBeVisible()
  })

  await test.step('en oscuro y en el móvil', async () => {
    for (const [n, tema, ancho] of [['oscuro', 'dark', 1280], ['movil', 'light', 390]] as const) {
      await p.emulateMedia({ colorScheme: tema })
      await p.setViewportSize({ width: ancho, height: 850 })
      await p.goto(`${base}/compras/escaner`)
      await accesible(p)
      expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `lista ${n}`).toBe(true)
      await foto(p, `2-lista-${n}`)
      await lista.getByRole('link', { name: 'Talleres Ruiz SL' }).click()
      await expect(p.getByText('Cuadra con el total')).toBeVisible()
      await accesible(p)
      expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `revisar ${n}`).toBe(true)
      await foto(p, `2-revisar-${n}`)
    }
  })
  expect(ajenas).toEqual([])
  expect(errores).toEqual([])
})

test('con el móvil: una foto, un toque y a revisar, aunque el servidor tarde', async ({ browser, baseURL }) => {
  const { defaultBrowserType: _, ...iphone } = devices['iPhone 13']
  void _
  const p = await browser.newPage({ ...iphone, baseURL, locale: 'es-ES', timezoneId: 'Europe/Madrid' }), docs = await documentos(browser), comida = docs.find((x) => x.nombre === 'comida.jpg')!
  await entrar(p)
  await p.goto('/empresas')
  await p.getByRole('link', { name: new RegExp(NOSOTROS.nombre) }).tap()
  await expect(p).toHaveURL(/\/inicio/)
  await p.waitForLoadState('networkidle')
  await p.route(/\/e\//, async (r) => { await new Promise((x) => setTimeout(x, 1500)); await r.continue().catch(() => {}) })
  await p.getByRole('button', { name: 'Nuevo', exact: true }).tap()
  await p.getByRole('menuitem', { name: 'Escanear gastos' }).tap()
  await expect(p.getByRole('heading', { level: 1, name: 'Escáner' })).toBeVisible()
  await expect(p.getByText('Elegir archivos')).toBeHidden()
  const [elegir] = await Promise.all([p.waitForEvent('filechooser'), p.getByText('Hacer una foto').tap()])
  await elegir.setFiles({ name: 'image.jpg', mimeType: 'image/jpeg', buffer: comida.contenido })
  await expect(p.getByText('Subiendo…')).toBeVisible({ timeout: 1000 })
  // Se abre antes de que termine de leerse
  const fila = p.getByRole('listitem').filter({ hasText: 'image.jpg' }).getByRole('link')
  await fila.tap()
  await expect(p.getByLabel('Número del ticket')).toHaveValue('T-004512', { timeout: 30_000 })
  await expect(p.getByText('Cuadra con el total')).toBeVisible()
  await expect(p.getByText('Este archivo ya lo has subido antes')).toBeVisible()
  await p.close()
})
