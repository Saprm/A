import { expect, test, type Page } from '@playwright/test'
import { totp } from '../totp'

/** Animaciones y transiciones que arrancan al hacer algo: nombre y duración total. */
const vigilar = (p: Page) => p.addInitScript(() => {
  const w = window as unknown as { vistas: string[] }
  w.vistas = []
  document.addEventListener('animationstart', (e) => w.vistas.push(e.animationName), true)
  document.addEventListener('transitionstart', (e) => w.vistas.push(`${(e.target as Element).tagName}:${e.propertyName}`), true)
})
const tras = async (p: Page, hacer: () => Promise<unknown>) => {
  await p.waitForTimeout(400)
  await p.evaluate(() => { (window as unknown as { vistas: string[] }).vistas = [] })
  await hacer()
  await p.waitForTimeout(400)
  return p.evaluate(() => (window as unknown as { vistas: string[] }).vistas)
}

test('las pantallas y los controles se mueven, y se respeta a quien pide menos movimiento', async ({ page: p }) => {
  await vigilar(p)
  await p.goto('/entrar')
  await p.getByLabel('Email').fill('ana@prueba.es')
  await p.getByLabel('Contraseña').fill('una clave larga')
  await p.getByRole('button', { name: 'Entrar' }).click()
  const secreto = process.env.TOTP_PRUEBA!
  await p.getByLabel(/^Código de/).fill(totp(secreto))
  await p.getByRole('button', { name: 'Comprobar' }).click()
  await expect(p).toHaveURL(/inicio/)

  const ajustes = p.getByRole('link', { name: 'Ajustes' })
  const fondo = p.locator('nav[aria-label="Menú principal"] > span')
  const antes = (await fondo.boundingBox())!
  expect(await tras(p, () => ajustes.click())).toEqual(expect.arrayContaining(['aparecer', 'SPAN:transform']))
  await expect(p).toHaveURL(/ajustes/)
  const destino = (await ajustes.boundingBox())!, llegada = (await fondo.boundingBox())!
  expect(llegada.x).toBeGreaterThan(antes.x)
  expect(Math.abs(llegada.x - destino.x)).toBeLessThan(2)
  expect(Math.abs(llegada.width - destino.width)).toBeLessThan(2)

  expect(await tras(p, () => p.getByRole('link', { name: 'Historial' }).click())).toContain('aparecer')
  expect(await tras(p, () => p.getByRole('button', { name: /Cambiar de empresa/ }).click())).toContain('crecer')
  expect(await tras(p, () => p.keyboard.press('Escape'))).toContain('encoger')
  await expect(p.getByRole('menu')).toHaveCount(0)
  expect(await tras(p, () => p.getByRole('button', { name: 'Ayuda' }).click())).toEqual(expect.arrayContaining(['crecer', 'velo']))
  await p.screenshot({ path: 'pruebas/resultados-web/fotos/4-ayuda.png' })
  await p.keyboard.press('Escape')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  expect(await tras(p, () => p.getByRole('button', { name: /tema oscuro/ }).click())).toContain('brotar')
  await expect(p.locator('html')).toHaveAttribute('data-tema', 'oscuro')

  // Al pulsar, el botón se hunde
  const boton = p.getByRole('button', { name: 'Ayuda' })
  await boton.hover()
  await p.mouse.down()
  await p.waitForTimeout(150)
  expect(await boton.evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a)).toBeCloseTo(0.95, 2)
  await p.mouse.move(0, 0)
  await p.mouse.up()

  await p.emulateMedia({ reducedMotion: 'reduce' })
  const lentas = await p.evaluate(() => [...document.querySelectorAll('*')].filter((e) => { const c = getComputedStyle(e); return [c.animationDuration, c.transitionDuration, c.animationDelay].some((d) => d.split(',').some((x) => parseFloat(x) > 0.001)) }).length)
  expect(lentas).toBe(0)
})
