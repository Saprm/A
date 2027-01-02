import { devices, expect, test, type Page } from '@playwright/test'
import { abrirEjemplo, accesible, entrar } from './ayudas'

const fotos = (prefijo: string) => (p: Page, n: string) => p.screenshot({ path: `pruebas/resultados/fotos/f4c-${prefijo}${n}.png`, fullPage: true, animations: 'disabled' })
const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }), este = Number(hoy.slice(0, 4)), anio = este - 1
const vigilar = (p: Page) => {
  const errores: string[] = []
  p.on('pageerror', (e) => errores.push(e.message))
  p.on('console', (m) => { if (m.type() === 'error') errores.push(`${m.text()} ${m.location().url}`) })
  return errores
}

test('fase 4, parte 3: la empresa de ejemplo cierra el año y saca sus cuentas', async ({ page: p }) => {
  const errores = vigilar(p), foto = fotos('')
  const boton = (n: string | RegExp) => p.getByRole('button', { name: n }), dialogo = p.getByRole('dialog'), titulo = (n: string | RegExp) => p.getByRole('heading', { level: 1, name: n })
  const dentro = (n: string | RegExp) => dialogo.getByRole('button', { name: n }), paso = (n: string) => p.locator('details', { has: p.getByRole('heading', { level: 2, name: n, exact: true }) })
  const abrir = async (n: string) => { const d = paso(n); if (!await d.evaluate((x: HTMLDetailsElement) => x.open)) await d.locator('summary').click(); return d }
  const fila = (n: string) => p.locator('main li > div, main li > details > summary').filter({ hasText: new RegExp(`^${n}-?[\\d.]`) }).first()
  const total = async (fecha: string, n: string) => { await p.goto(`${base}/contabilidad/balances?hasta=${fecha}`); return (await fila(n).innerText()).match(/[\d.]+,\d\d/)![0] }
  await entrar(p)
  await abrirEjemplo(p)
  const base = p.url().replace(/(\/e\/[^/]+).*/, '$1')

  await test.step('el IVA, trimestre a trimestre', async () => {
    await p.goto(`${base}/contabilidad/cierre`)
    await expect(titulo(`Cierre de ${anio}`)).toBeVisible()
    await accesible(p); await foto(p, '01-cierre')
    await abrir('IVA de cada trimestre')
    for (const n of [1, 2, 3, 4]) {
      await boton(`Apuntar el trimestre ${n}`).click()
      await expect(dialogo.getByText(`IVA del trimestre ${n} de ${anio}`)).toBeVisible()
      if (n === 1) { await accesible(p); await foto(p, '02-iva') }
      await dentro('Crear este asiento').click()
      await expect(dialogo).toHaveCount(0)
      await expect(boton(`Apuntar el trimestre ${n}`)).toHaveCount(0)
      await abrir('IVA de cada trimestre')
    }
  })

  await test.step('amortización, existencias, deudas e impuesto', async () => {
    await abrir('Amortización')
    await boton('Apuntar la amortización').click(); await foto(p, '03-amortizar'); await dentro('Crear este asiento').click()
    await expect(dialogo).toHaveCount(0)
    await abrir('Existencias')
    await p.getByLabel('Otra clase de existencias').selectOption({ index: 1 })
    await p.getByLabel(/a 31 de diciembre/).first().fill('600')
    await accesible(p); await foto(p, '04-existencias')
    await paso('Existencias').getByRole('button', { name: 'Crear este asiento' }).click()
    await expect(paso('Existencias').getByText('Hecho', { exact: true })).toBeVisible()
    await abrir('Deudas que vencen pronto')
    if (await paso('Deudas que vencen pronto').getByText('Pendiente', { exact: true }).count()) { await boton('Pasarlo a corto plazo').click(); await dentro('Crear este asiento').click(); await expect(dialogo).toHaveCount(0) }
    await abrir('Impuesto de sociedades')
    await p.getByLabel('Gastos que Hacienda no admite').fill('100')
    await expect(paso('Impuesto de sociedades').getByText(`Impuesto de sociedades de ${anio}`)).toBeVisible()
    await accesible(p); await foto(p, '05-impuesto')
    await boton('Apuntar el impuesto').click()
    await expect(paso('Impuesto de sociedades').getByText('Hecho', { exact: true })).toBeVisible()
  })

  await test.step('cerrar: el balance cuadra y el resultado es el de pérdidas y ganancias', async () => {
    const antes = await total(`${anio}-12-31`, 'Activo'), pasivo = await total(`${anio}-12-31`, 'Patrimonio neto y pasivo')
    expect(pasivo).toBe(antes)
    await p.goto(`${base}/contabilidad/cierre`)
    const d = await abrir('Cerrar y abrir'), gana = (await d.getByText(/^Has (ganado|perdido)/).textContent())!.match(/[\d.]+,\d\d/)![0]
    await accesible(p); await foto(p, '06-cerrar')
    await boton(`Cerrar ${anio} y abrir ${este}`).click()
    await accesible(p); await foto(p, '07-confirmar')
    await dentro(/^Cerrar/).last().click()
    await expect(p.getByRole('heading', { name: `${anio} está cerrado` })).toBeVisible()
    await accesible(p); await foto(p, '08-cerrado')
    await p.goto(`${base}/contabilidad/balances?ver=resultado&hasta=${anio}-12-31`)
    await expect(fila('Resultado del ejercicio')).toContainText(gana)
    await foto(p, '09-resultado')
    expect(await total(`${anio}-12-31`, 'Activo')).toBe(antes)
    expect(await total(hoy, 'Activo')).toBe(await total(hoy, 'Patrimonio neto y pasivo'))
    await p.goto(`${base}/contabilidad/asientos`); await expect(p.getByText(`Apertura de ${este}`).first()).toBeVisible(); await foto(p, '10-diario')
  })

  await test.step('las cuentas anuales, su memoria y el PDF', async () => {
    await p.goto(`${base}/contabilidad/cuentas?anio=${anio}`)
    await accesible(p); await foto(p, '11-cuentas')
    const r = await p.request.get(`${base}/contabilidad/cuentas/pdf?anio=${anio}`)
    expect([r.status(), (await r.body()).subarray(0, 5).toString()]).toEqual([200, '%PDF-'])
  })

  await test.step('deshacer el cierre', async () => {
    await p.goto(`${base}/contabilidad/cierre?anio=${anio}`)
    await boton('Deshacer el cierre').click(); await dentro('Deshacer el cierre').click()
    await expect(p.getByRole('heading', { name: `${anio} está cerrado` })).toHaveCount(0)
  })
  expect(errores).toEqual([])
})

test('fase 4, parte 3: un autónomo con la contabilidad simplificada', async ({ page: p }) => {
  const errores = vigilar(p), foto = fotos('a-')
  const boton = (n: string | RegExp) => p.getByRole('button', { name: n }), enlace = (n: string | RegExp) => p.getByRole('link', { name: n }), dialogo = p.getByRole('dialog'), titulo = (n: string | RegExp) => p.getByRole('heading', { level: 1, name: n })
  await entrar(p)
  await p.goto('/empresas')
  await foto(p, '00-empresas')
  await boton('Crear un autónomo de ejemplo').click()
  await expect(p).toHaveURL(/\/inicio/)
  const base = p.url().replace(/(\/e\/[^/]+).*/, '$1'), menu = p.getByRole('navigation', { name: 'Menú principal' })

  await test.step('los libros, y nada de asientos', async () => {
    await foto(p, '01-inicio')
    await menu.getByRole('link', { name: 'Contabilidad' }).click()
    await expect(titulo(/ de \d{4}$/)).toBeVisible()
    for (const n of ['Asientos', 'Balances', 'Plan de cuentas', 'Cierre']) await expect(enlace(n)).toHaveCount(0)
    await accesible(p); await foto(p, '02-resumen')
    for (const libro of ['ingresos', 'gastos', 'bienes', 'provisiones']) {
      await p.goto(`${base}/contabilidad/libros?ver=${libro}&anio=${anio}`)
      await expect(p.getByText('No hay nada anotado')).toHaveCount(0)
      await accesible(p); await foto(p, `03-${libro}`)
      const r = await p.request.get(`${base}/exportar?que=libro-${libro}&anio=${anio}`)
      expect([libro, r.status(), (await r.text()).trim().split('\n').length > 1]).toEqual([libro, 200, true])
    }
    await p.goto(`${base}/contabilidad/asientos`)
    await expect(p).toHaveURL(/contabilidad\/libros/)
  })

  await test.step('una factura y un gasto enseñan su anotación', async () => {
    await p.goto(`${base}/ventas/facturas`); await p.getByRole('row').nth(1).getByRole('link').first().click()
    await expect(p.getByText('En tus libros')).toBeVisible()
    await accesible(p); await foto(p, '04-factura')
    await p.goto(`${base}/compras/gastos`); await p.getByRole('row').nth(1).getByRole('link').first().click()
    await expect(p.getByText('En tus libros')).toBeVisible()
    await accesible(p); await foto(p, '05-gasto')
  })

  await test.step('una provisión y otro ingreso', async () => {
    await p.goto(`${base}/contabilidad/libros?ver=provisiones&anio=${anio}`)
    await boton('Anotar una provisión').click(); await accesible(p); await foto(p, '06-provision')
    await p.keyboard.press('Escape')
    await p.goto(`${base}/contabilidad/libros?ver=ingresos&anio=${anio}`)
    await boton('Anotar otro ingreso').click()
    await dialogo.getByLabel('Concepto').or(dialogo.getByLabel('Para qué es')).first().fill('Ayuda del ayuntamiento'); await dialogo.getByLabel('Importe').fill('300'); await dialogo.getByLabel('Fecha').fill(hoy)
    await accesible(p); await foto(p, '07-ingreso')
    await dialogo.getByRole('button', { name: 'Anotar', exact: true }).click()
    await expect(dialogo).toHaveCount(0)
  })

  await test.step('pasar a la completa y volver', async () => {
    await p.goto(`${base}/ajustes/contabilidad`); await accesible(p); await foto(p, '08-ajustes')
    await enlace('Pasar a la completa').click()
    await expect(titulo('Saldos para empezar la completa')).toBeVisible()
    await accesible(p); await foto(p, '09-saldos')
    await boton(/^(Guardar|Pasar|Empezar)/).last().click()
    await expect(p).not.toHaveURL(/saldos/)
    await foto(p, '10-completa')
    await p.goto(`${base}/contabilidad/balances`); await accesible(p); await foto(p, '11-balance')
    await p.goto(`${base}/ajustes/contabilidad`)
    await boton('Pasar a la simplificada').click(); await dialogo.getByRole('button', { name: 'Pasar a la simplificada' }).click()
    await expect(enlace('Pasar a la completa')).toBeVisible()
  })

  await test.step('al crear la empresa se elige', async () => {
    await p.goto('/empresas/nueva')
    await expect(p.getByLabel('Cómo llevas la contabilidad')).toHaveCount(0)
    await p.getByLabel(/Tipo/).first().selectOption({ value: 'autonomo' })
    await expect(p.getByLabel('Cómo llevas la contabilidad')).toHaveValue('simplificada')
    await accesible(p); await foto(p, '12-nueva')
  })
  expect(errores).toEqual([])
})

const { defaultBrowserType: _, ...iphone } = devices['iPhone 13']
void _
test.describe('en el móvil', () => {
  test.use(iphone)
  test('fase 4, parte 3: cierre y libros con el dedo', async ({ page: p }) => {
    const errores = vigilar(p), foto = fotos('m-')
    await entrar(p)
    await abrirEjemplo(p)
    const sl = p.url().replace(/(\/e\/[^/]+).*/, '$1')
    await p.goto('/empresas'); await p.getByRole('link', { name: /Nora Vidal/ }).or(p.getByRole('button', { name: 'Crear un autónomo de ejemplo' })).first().tap(); await expect(p).toHaveURL(/inicio/)
    const au = p.url().replace(/(\/e\/[^/]+).*/, '$1')
    await expect(p.getByText(/^Empresa de ejemplo/)).toBeVisible()
    for (const [n, u] of [['1-cierre', `${sl}/contabilidad/cierre?anio=${anio}`], ['2-cuentas', `${sl}/contabilidad/cuentas?anio=${anio}`], ['3-libros', `${au}/contabilidad/libros?anio=${anio}`], ['4-gastos', `${au}/contabilidad/libros?ver=gastos&anio=${anio}`], ['5-bienes', `${au}/contabilidad/libros?ver=bienes&anio=${anio}`], ['6-saldos', `${au}/contabilidad/saldos`], ['7-resumen', `${au}/contabilidad/resumen`]] as const) {
      await p.goto(u); await expect(p.getByRole('heading', { level: 1 })).toBeVisible()
      expect([n, await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)]).toEqual([n, 0])
      await accesible(p); await foto(p, n)
    }
    await p.route(/\/e\//, async (r) => { await new Promise((x) => setTimeout(x, 1500)); await r.continue().catch(() => {}) })
    await p.goto(`${au}/contabilidad/libros?anio=${anio}`)
    await p.getByRole('navigation', { name: 'Elegir libro' }).getByRole('link', { name: 'Gastos' }).tap()
    await expect(p).toHaveURL(/ver=gastos/)
    await p.goto(`${sl}/contabilidad/cierre?anio=${anio}`)
    await p.locator('details', { has: p.getByRole('heading', { level: 2, name: 'IVA de cada trimestre', exact: true }) }).locator('summary').tap()
    await p.getByRole('button', { name: 'Apuntar el trimestre 1' }).tap()
    await p.getByRole('dialog').getByRole('button', { name: 'Crear este asiento' }).tap()
    await expect(p.getByRole('dialog')).toHaveCount(0)
    await expect(p.getByRole('button', { name: 'Apuntar el trimestre 1' })).toHaveCount(0)
    expect(errores).toEqual([])
  })
})
