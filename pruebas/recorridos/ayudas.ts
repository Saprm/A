import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'

export async function accesible(p: Page) {
  await expect(p.locator('.esqueleto, .latido')).toHaveCount(0)
  await expect(p).toHaveTitle(/./)
  await p.waitForTimeout(50)
  await p.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))))
  const mirar = () => new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  let r = await mirar()
  // Mientras la pantalla se pone al día, la pestaña late y pierde color un instante. Un contraste malo de verdad sigue ahí después
  for (let i = 0; i < 3 && r.violations.length && r.violations.every((v) => v.id === 'color-contrast'); i++) { await p.waitForTimeout(700); r = await mirar() }
  expect.soft(r.violations.map((v) => `${p.url()} ${v.id}: ${v.nodes[0]!.html}`)).toEqual([])
}

export async function entrar(p: Page) {
  await p.goto('/')
  if (/primer-uso/.test(p.url())) {
    await p.getByLabel('Tu nombre').fill('Marcos Gil')
    await p.getByLabel('Tu email').fill('marcos@prueba.es')
    await p.getByLabel('Contraseña', { exact: true }).fill('la clave de marcos')
    await p.getByLabel('Repite la contraseña').fill('la clave de marcos')
    await p.getByRole('button', { name: 'Crear mi usuario' }).click()
  } else {
    // Después del recorrido de la fase 0, Marcos ya existe
    await p.getByLabel('Email').fill('marcos@prueba.es')
    await p.getByLabel('Contraseña').fill('la clave de marcos')
    await p.getByRole('button', { name: 'Entrar' }).click()
  }
  await expect(p).not.toHaveURL(/entrar|primer-uso/)
}

/** La empresa de ejemplo, que se crea la primera vez. */
export async function abrirEjemplo(p: Page) {
  await p.goto('/empresas')
  const hay = p.getByRole('link', { name: /Cafés Levante/ }), crear = p.getByRole('button', { name: /empresa de ejemplo/ })
  await expect(hay.or(crear).first()).toBeVisible()
  await (await hay.count() ? hay.first() : crear).click()
  await expect(p).toHaveURL(/\/inicio/)
}
