import { createHmac } from 'node:crypto'
import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** Código de 6 cifras como el que daría la aplicación del móvil (RFC 6238). */
function totp(secreto: string) {
  const bits = [...secreto].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('')
  const clave = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)))
  const cuenta = Buffer.alloc(8)
  cuenta.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)))
  const h = createHmac('sha1', clave).update(cuenta).digest()
  const i = h[19]! & 15
  return String((h.readUInt32BE(i) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}

const foto = (p: Page, n: string) => p.screenshot({ path: `pruebas/resultados/fotos/${n}.png`, fullPage: true, animations: 'disabled' })

async function accesible(p: Page) {
  await p.waitForTimeout(250)
  const r = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(r.violations.map((v) => `${p.url()} ${v.id}: ${v.nodes[0]!.html}`)).toEqual([])
}

test('recorrido de la fase 0', async ({ page: p, browser }) => {
  const errores: string[] = []
  p.on('pageerror', (e) => errores.push(e.message))
  p.on('console', (m) => { if (m.type() === 'error' && !/status of (401|400|404)/.test(m.text())) errores.push(m.text()) })
  let empresaA = '', empresaB = ''
  const boton = (n: string | RegExp) => p.getByRole('button', { name: n })

  await test.step('la primera persona crea su usuario', async () => {
    await p.goto('/')
    await expect(p).toHaveURL(/primer-uso/)
    await foto(p, '01-primer-uso')
    await accesible(p)
    await p.getByLabel('Tu nombre').fill('Ana Beltrán')
    await p.getByLabel('Tu email').fill('ana@prueba.es')
    await p.getByLabel('Contraseña', { exact: true }).fill('corta')
    await p.getByLabel('Repite la contraseña').fill('otra')
    await boton('Crear mi usuario').click()
    await expect(p.getByText('La contraseña debe tener al menos 10 caracteres.')).toBeVisible()
    await expect(p.getByLabel('Tu email')).toHaveValue('ana@prueba.es')
    await p.getByLabel('Contraseña', { exact: true }).fill('una clave larga')
    await p.getByLabel('Repite la contraseña').fill('una clave larga')
    await boton('Crear mi usuario').click()
    await expect(p.getByRole('heading', { name: 'Aún no tienes ninguna empresa' })).toBeVisible()
    await foto(p, '02-sin-empresas')
  })

  await test.step('crea dos empresas, con validación y borrador', async () => {
    await p.getByRole('link', { name: 'Crear una empresa' }).click()
    await p.getByLabel('Nombre fiscal').fill('Taller Ribera SL')
    await p.reload()
    await expect(p.getByLabel('Nombre fiscal')).toHaveValue('Taller Ribera SL')
    await p.getByLabel('NIF').fill('A28015865')
    await p.getByLabel('Código postal').fill('35001')
    await boton('Crear la empresa').click()
    await expect(p.getByText('empieza por B')).toBeVisible()
    await expect(p.getByText('Canarias, Ceuta y Melilla')).toBeVisible()
    await foto(p, '03-empresa-errores')
    await accesible(p)
    await p.getByLabel('NIF', { exact: false }).first().fill('B12345670')
    await p.getByLabel('Código postal').fill('28013')
    await boton('Crear la empresa').click()
    await p.getByLabel('Lo he comprobado y es correcto').check()
    await boton('Crear la empresa').click()
    await expect(p).toHaveURL(/\/e\/[\w-]+\/inicio/)
    empresaA = p.url().split('/')[4]!
    await expect(p.getByText('Taller Ribera SL').last()).toBeVisible()

    await p.goto('/empresas/nueva')
    await expect(p.getByLabel('Nombre fiscal')).toHaveValue('')
    await p.getByLabel('Tipo de empresa').selectOption('autonomo')
    await p.getByLabel('Nombre fiscal').fill('Lucía Ferrer Pons')
    await p.getByLabel('NIF').fill('12345678Z')
    await boton('Crear la empresa').click()
    await expect(p).toHaveURL(/\/e\/[\w-]+\/inicio/)
    empresaB = p.url().split('/')[4]!
    expect(empresaB).not.toBe(empresaA)
    await foto(p, '04-inicio')
    await accesible(p)
  })

  await test.step('cambia de empresa con el selector y con el buscador', async () => {
    await boton(/Cambiar de empresa/).click()
    await foto(p, '05-selector')
    await p.getByRole('menuitem', { name: 'Taller Ribera SL' }).click()
    await expect(p).toHaveURL(new RegExp(empresaA))
    await p.keyboard.press('Control+k')
    await p.getByRole('combobox').fill('lucia')
    await foto(p, '06-buscador')
    await p.keyboard.press('Enter')
    await expect(p).toHaveURL(new RegExp(empresaB))
  })

  await test.step('cambia un dato y queda en el historial de esa empresa, no en el de la otra', async () => {
    await p.goto(`/e/${empresaA}/ajustes/empresa`)
    await p.getByLabel('Teléfono').fill('600 111 222')
    await p.getByLabel('NIF').first().fill('B12345674')
    await boton('Guardar cambios').click()
    await expect(p.getByText('Cambios guardados.')).toBeVisible()
    await expect(p.getByLabel('Teléfono')).toHaveValue('600 111 222')
    await foto(p, '07-ajustes-empresa')
    await accesible(p)
    await p.getByRole('link', { name: 'Historial' }).click()
    await p.getByText('ha cambiado la empresa').first().click()
    await expect(p.getByRole('cell', { name: '600 111 222' })).toBeVisible()
    await foto(p, '08-historial')
    await accesible(p)
    await p.goto(`/e/${empresaB}/ajustes/historial`)
    await expect(p.getByText('ha creado la empresa Lucía Ferrer Pons')).toBeVisible()
    await expect(p.getByText('Taller Ribera')).toHaveCount(0)
  })

  let temporal = ''
  await test.step('da acceso a otra persona', async () => {
    await p.goto(`/e/${empresaB}/ajustes/usuarios`)
    await boton('Añadir a una persona').click()
    await p.getByLabel('Nombre').fill('Marcos Gil')
    await p.getByLabel('Email').fill('marcos@prueba.es')
    await p.getByRole('radio', { name: /Contable/ }).check()
    await accesible(p)
    await boton('Dar acceso').click()
    temporal = (await p.getByRole('dialog').locator('code').textContent())!
    await foto(p, '09-clave-temporal')
    await boton('Ya la he copiado').click()
    await expect(p.getByText('marcos@prueba.es')).toBeVisible()
    await p.getByLabel('Rol de Ana Beltrán').selectOption('contable')
    await expect(p.getByText('necesita al menos un administrador')).toBeVisible()
    await foto(p, '10-usuarios')
    await accesible(p)
  })

  await test.step('esa persona pone su contraseña y solo ve lo suyo', async () => {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' })
    const m = await c.newPage()
    await m.goto('/')
    await m.getByLabel('Email').fill('marcos@prueba.es')
    await m.getByLabel('Contraseña').fill('equivocada')
    await m.getByRole('button', { name: 'Entrar' }).click()
    await expect(m.getByText('no son correctos')).toBeVisible()
    await foto(m, '11-entrar-movil')
    await accesible(m)
    await m.getByLabel('Contraseña').fill(temporal)
    await m.getByRole('button', { name: 'Entrar' }).click()
    await expect(m).toHaveURL(/cambiar-clave/)
    // No puede saltarse el cambio
    await m.goto(`/e/${empresaB}/inicio`)
    await expect(m).toHaveURL(/cambiar-clave/)
    await m.getByLabel('Contraseña temporal').fill(temporal)
    await m.getByLabel('Contraseña nueva', { exact: true }).fill('la clave de marcos')
    await m.getByLabel('Repite la contraseña nueva').fill('la clave de marcos')
    await m.getByRole('button', { name: 'Guardar mi contraseña' }).click()
    await expect(m).toHaveURL(new RegExp(`${empresaB}/inicio`))
    await expect(m.getByRole('link', { name: 'Ajustes' })).toHaveCount(0)
    await foto(m, '12-inicio-movil-oscuro')
    await accesible(m)
    expect(await m.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    for (const ruta of [`/e/${empresaA}/inicio`, `/e/${empresaA}/ajustes/empresa`, `/e/${empresaB}/ajustes/usuarios`, '/copias', '/api/copias/cuadra_2026-01-01_000000_manual.cuadra', '/e/x/inicio']) {
      const r = await c.request.get(ruta)
      expect(r.status(), ruta).toBe(404)
      expect(await r.text(), ruta).not.toContain('Taller Ribera')
    }
    await c.close()
  })

  await test.step('nadie puede registrarse por su cuenta', async () => {
    const r = await p.request.post('/api/auth/sign-up/email', { data: { name: 'X', email: 'x@prueba.es', password: 'una clave larga' }, headers: { origin: 'http://localhost:3100' } })
    expect(r.ok()).toBe(false)
    await p.goto('/primer-uso')
    await expect(p).not.toHaveURL(/primer-uso/)
  })

  await test.step('copia de seguridad, descarga y clave', async () => {
    await p.goto('/copias')
    await boton('Hacer una copia ahora').click()
    await expect(p.getByText('Copia hecha y comprobada.')).toBeVisible()
    const descarga = p.waitForEvent('download')
    await p.getByRole('link', { name: /^Descargar/ }).first().click()
    expect((await descarga).suggestedFilename()).toMatch(/_manual\.cuadra$/)
    await p.getByLabel('Carpeta').fill('Copias')
    await boton('Guardar cambios').click()
    await expect(p.getByText('Escribe la ruta completa')).toBeVisible()
    await p.getByLabel('Tu contraseña').fill('mal')
    await boton('Ver la clave').click()
    await expect(p.getByText('La contraseña actual no es correcta.')).toBeVisible()
    await p.getByLabel('Tu contraseña').fill('una clave larga')
    await boton('Ver la clave').click()
    await expect(p.locator('code')).toHaveText(/^([0-9A-F]{4}-){15}[0-9A-F]{4}$/)
    await boton('Ya la he guardado en un lugar seguro').click()
    await expect(p.getByText('Has confirmado que la clave está guardada.')).toBeVisible()
    await foto(p, '13-copias')
    await accesible(p)
  })

  await test.step('tema oscuro con un botón, y se recuerda', async () => {
    await boton('Usar el tema oscuro').click()
    await p.goto(`/e/${empresaB}/inicio`)
    await expect(p.locator('html')).toHaveAttribute('data-tema', 'oscuro')
    await foto(p, '14-inicio-oscuro')
    await accesible(p)
    for (const [r, n] of [['copias', '15'], [`e/${empresaB}/ajustes/usuarios`, '16'], [`e/${empresaB}/ajustes/historial`, '17']]) {
      await p.goto(`/${r}`)
      await foto(p, `${n}-oscuro`)
      await accesible(p)
    }
    await p.goto(`/e/${empresaB}/inicio`)
    await boton('Plegar el menú').click()
    await p.reload()
    await expect(boton('Desplegar el menú')).toBeVisible()
  })

  await test.step('verificación en dos pasos', async () => {
    await p.goto('/cuenta')
    await p.getByLabel('Escribe tu contraseña para continuar').fill('una clave larga')
    await boton('Activar').click()
    const secreto = (await p.locator('code').first().textContent())!
    const reserva = (await p.locator('code').nth(1).textContent())!.split(/\s+/)[0]!
    await foto(p, '18-dos-pasos')
    await accesible(p)
    await p.getByLabel(/Escribe las 6 cifras/).fill(totp(secreto))
    await boton('Terminar de activar').click()
    await expect(p.getByText('Verificación en dos pasos activada.')).toBeVisible()
    for (const [modo, codigo] of [['app', () => totp(secreto)], ['reserva', () => reserva]] as const) {
      await boton(/Menú de/).click()
      await p.getByRole('menuitem', { name: 'Cerrar sesión' }).click()
      await expect(p).toHaveURL(/entrar/)
      await p.getByLabel('Email').fill('ana@prueba.es')
      await p.getByLabel('Contraseña').fill('una clave larga')
      await boton('Entrar').click()
      await expect(p.getByRole('heading', { name: 'Escribe el código' })).toBeVisible()
      if (modo === 'reserva') await boton('Usar un código de reserva').click()
      await p.getByLabel(/^Código de/).fill(codigo())
      await boton('Comprobar').click()
      await expect(p).toHaveURL(/inicio/)
    }
  })

  await test.step('papelera y recuperación', async () => {
    await p.goto(`/e/${empresaA}/ajustes/empresa`)
    await boton('Enviar a la papelera').click()
    await p.getByRole('dialog').getByRole('button', { name: 'Enviar a la papelera' }).click()
    await expect(p).toHaveURL(/\/empresas$/)
    expect((await p.request.get(`/e/${empresaA}/inicio`)).status()).toBe(404)
    await boton('Recuperar: Taller Ribera SL').click()
    await expect(p.getByRole('link', { name: /Taller Ribera SL/ })).toBeVisible()
    await foto(p, '19-empresas')
    await accesible(p)
  })

  expect(errores).toEqual([])
})
