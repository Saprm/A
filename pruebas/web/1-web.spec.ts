import { AxeBuilder } from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { totp } from '../totp'

test('versión de prueba en internet, desde el móvil', async ({ page: p }) => {
  const errores: string[] = []
  p.on('pageerror', (e) => errores.push(e.message))
  const foto = (n: string) => p.screenshot({ path: `pruebas/resultados-web/fotos/${n}.png`, fullPage: true })
  const accesible = async () => {
    await expect(p.locator('.esqueleto')).toHaveCount(0)
    await expect(p).toHaveTitle(/./)
    await p.waitForTimeout(50)
    await p.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))))
    expect((await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations.map((v) => `${p.url()} ${v.id}: ${v.nodes[0]!.html}`)).toEqual([])
  }
  const boton = (n: string | RegExp) => p.getByRole('button', { name: n })

  await test.step('sin la invitación nadie puede quedarse con el programa', async () => {
    for (const r of ['/', '/primer-uso', '/primer-uso?codigo=otra']) {
      await p.goto(r)
      await expect(p.getByText('hace falta el enlace completo')).toBeVisible()
      await expect(p.getByLabel('Tu email')).toHaveCount(0)
    }
  })

  await test.step('con ella, crea su usuario', async () => {
    await p.goto('/primer-uso?codigo=invitacion-de-prueba')
    await p.getByLabel('Tu nombre').fill('Ana Beltrán')
    await p.getByLabel('Tu email').fill('ana@prueba.es')
    await p.getByLabel('Contraseña', { exact: true }).fill('una clave larga')
    await p.getByLabel('Repite la contraseña').fill('una clave larga')
    await foto('1-invitada')
    // Quitar la invitación del formulario tampoco sirve
    await p.locator('input[name=invitacion]').evaluate((e: HTMLInputElement) => { e.value = 'falsa' })
    await boton('Crear mi usuario').click()
    await expect(p.getByText('hace falta el enlace completo')).toBeVisible()
    await p.reload()
    await p.getByLabel('Tu nombre').fill('Ana Beltrán')
    await p.getByLabel('Tu email').fill('ana@prueba.es')
    await p.getByLabel('Contraseña', { exact: true }).fill('una clave larga')
    await p.getByLabel('Repite la contraseña').fill('una clave larga')
    await boton('Crear mi usuario').click()
    await expect(p).toHaveURL(/activar-dos-pasos/)
  })

  let secreto = ''
  await test.step('los dos pasos son obligatorios', async () => {
    for (const r of ['/empresas', '/cuenta', '/copias']) {
      await p.goto(r)
      await expect(p).toHaveURL(/activar-dos-pasos/)
    }
    await p.getByLabel('Escribe tu contraseña para continuar').fill('una clave larga')
    await boton('Activar').click()
    secreto = (await p.locator('code').first().textContent())!
    await expect(p.getByRole('link', { name: /abrir la aplicación/ })).toHaveAttribute('href', /^otpauth:\/\/totp\//)
    await foto('2-dos-pasos')
    await accesible()
    await p.getByLabel(/Escribe las 6 cifras/).fill(totp(secreto))
    await boton('Terminar de activar').click()
    await p.getByRole('link', { name: 'Continuar' }).click()
    await expect(p.getByRole('heading', { name: 'Aún no tienes ninguna empresa' })).toBeVisible()
  })

  await test.step('dos empresas separadas, sin rastro de las copias', async () => {
    const urls: string[] = []
    for (const n of ['Taller Ribera SL', 'Lucía Ferrer SL']) {
      await p.goto('/empresas/nueva')
      await p.getByLabel('Nombre fiscal').fill(n)
      await boton('Crear la empresa').click()
      await expect(p).toHaveURL(/\/e\/[\w-]+\/inicio/)
      urls.push(p.url().replace('/inicio', ''))
    }
    await expect(p.getByText('Versión de prueba en internet')).toBeVisible()
    await expect(p.getByText(/copias/i)).toHaveCount(0)
    await foto('3-inicio')
    await accesible()
    await p.goto(`${urls[1]}/ajustes/historial`)
    await expect(p.getByText('ha creado la empresa Lucía Ferrer SL')).toBeVisible()
    await expect(p.getByText(/Taller Ribera|copias/i)).toHaveCount(0)
    expect((await p.request.get('/copias')).status()).toBe(404)
    expect((await p.request.get('/api/copias/x.cuadra')).status()).toBe(404)
  })

  await test.step('sale y vuelve a entrar con el código', async () => {
    await boton(/Menú de/).click()
    await p.getByRole('menuitem', { name: 'Cerrar sesión' }).click()
    await p.getByLabel('Email').fill('ana@prueba.es')
    await p.getByLabel('Contraseña').fill('una clave larga')
    await boton('Entrar').click()
    await p.getByLabel(/^Código de/).fill(totp(secreto))
    await boton('Comprobar').click()
    await expect(p).toHaveURL(/inicio/)
  })
  expect(errores).toEqual([])
  // Para la prueba siguiente, que entra con este mismo usuario
  process.env.TOTP_PRUEBA = secreto
})
