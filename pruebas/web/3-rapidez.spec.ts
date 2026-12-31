import { expect, test, type Page } from '@playwright/test'
import { totp } from '../totp'

// La web gratuita tarda en contestar. Lo que se ve al pulsar no puede depender de eso.
const ESPERA_SERVIDOR = 800

/** Milisegundos entre pulsar y que algo cambie de verdad en pantalla. */
async function tardaEnResponder(p: Page, pulsar: () => Promise<unknown>, cambio: () => boolean) {
  await p.waitForTimeout(500)
  await p.evaluate((f) => {
    const w = window as unknown as { tarda: Promise<number> }
    const cambiado = new Function(`return (${f})()`) as () => boolean
    w.tarda = new Promise((listo) => addEventListener('click', () => {
      const inicio = performance.now()
      const mirar = () => { if (cambiado()) listo(Math.round(performance.now() - inicio)); else requestAnimationFrame(mirar) }
      requestAnimationFrame(mirar)
    }, { once: true, capture: true }))
  }, cambio.toString())
  await pulsar()
  return p.evaluate(() => (window as unknown as { tarda: Promise<number> }).tarda)
}

test('al pulsar se nota al momento, aunque el servidor tarde', async ({ page: p }) => {
  await p.goto('/entrar')
  await p.getByLabel('Email').fill('ana@prueba.es')
  await p.getByLabel('Contraseña').fill('una clave larga')
  await p.getByRole('button', { name: 'Entrar' }).click()
  await p.getByLabel(/^Código de/).fill(totp(process.env.TOTP_PRUEBA!))
  await p.getByRole('button', { name: 'Comprobar' }).click()
  await expect(p).toHaveURL(/inicio/)
  await p.waitForLoadState('networkidle')
  await p.route(/\/(e|empresas|cuenta)(\/|\?|$)/, async (r) => { await new Promise((x) => setTimeout(x, ESPERA_SERVIDOR)); await r.continue() })

  const medidas: Record<string, number> = {}
  const menu = p.getByRole('navigation', { name: 'Menú principal' })
  medidas.menuSeMarca = await tardaEnResponder(p, () => menu.getByRole('link', { name: 'Ajustes' }).click(), () => {
    const n = document.querySelector('nav[aria-label="Menú principal"]')!, a = n.querySelector<HTMLElement>('a[href*="ajustes"]')!, f = n.querySelector<HTMLElement>(':scope > span')!
    return f.getBoundingClientRect().left > a.offsetLeft / 4
  })
  await expect(p.getByLabel('Nombre fiscal')).toBeVisible()
  medidas.pestanaSeMarca = await tardaEnResponder(p, () => p.getByRole('link', { name: 'Usuarios' }).click(), () => {
    const n = document.querySelector('nav[aria-label="Secciones de ajustes"]')!, f = n.querySelector<HTMLElement>(':scope > span')!
    return f.getBoundingClientRect().left - n.getBoundingClientRect().left + n.scrollLeft > 15
  })
  await expect(p.getByText('ana@prueba.es')).toBeVisible()
  medidas.contenidoCambia = await tardaEnResponder(p, () => p.getByRole('link', { name: 'Historial' }).click(), () => !document.body.innerText.includes('ana@prueba.es'))
  await expect(p.getByText('ha creado la empresa').first()).toBeVisible()
  medidas.volverAInicio = await tardaEnResponder(p, () => menu.getByRole('link', { name: 'Inicio' }).click(), () => document.body.innerText.includes('Empresa abierta'))
  medidas.abrirMenu = await tardaEnResponder(p, () => p.getByRole('button', { name: /Cambiar de empresa/ }).click(), () => !!document.querySelector('[role=menu]'))
  await p.keyboard.press('Escape')

  // Recordar pantallas no puede enseñar datos antiguos: el historial ya se ha visto hace unos segundos
  await menu.getByRole('link', { name: 'Ajustes' }).click()
  await p.getByRole('link', { name: 'Usuarios' }).click()
  await p.getByRole('button', { name: 'Añadir a una persona' }).click()
  await p.getByLabel('Nombre').fill('Marcos Gil')
  await p.getByLabel('Email').fill('marcos@prueba.es')
  await p.getByRole('button', { name: 'Dar acceso' }).click()
  await expect(p.getByRole('dialog').locator('code')).toBeVisible()
  await p.getByRole('button', { name: 'Ya la he copiado' }).click()
  await p.getByRole('link', { name: 'Historial' }).click()
  await expect(p.getByText('ha dado acceso a Marcos Gil')).toBeVisible()
  console.log(JSON.stringify(medidas))
  for (const [k, ms] of Object.entries(medidas)) expect(ms, k).toBeLessThan(150)
})
