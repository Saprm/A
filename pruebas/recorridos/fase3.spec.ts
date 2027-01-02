import { expect, test, type Page } from '@playwright/test'
import { abrirEjemplo, accesible, entrar } from './ayudas'

const foto = (p: Page, n: string) => p.screenshot({ path: `pruebas/resultados/fotos/f3-${n}.png`, fullPage: true, animations: 'disabled' })

test('fase 3, parte 1: gastos a mano, su asiento y los pagos', async ({ page: p }) => {
  const errores: string[] = []
  p.on('pageerror', (e) => errores.push(e.message))
  p.on('console', (m) => { if (m.type() === 'error') errores.push(`${m.text()} ${m.location().url}`) })
  const boton = (n: string | RegExp) => p.getByRole('button', { name: n }), dialogo = p.getByRole('dialog')
  const AA = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }).slice(2, 4)
  const guardado = () => expect(p.getByText('Guardado', { exact: true })).toBeVisible()
  const cuenta = async (q: string, nombre: RegExp) => { await p.getByRole('combobox', { name: 'Tipo de gasto' }).last().fill(q); await p.getByRole('option', { name: nombre }).first().click() }
  let base = ''

  await test.step('empresa', async () => {
    await entrar(p)
    await p.goto('/empresas/nueva')
    await p.getByLabel('Nombre fiscal').fill('Gastos Claros SL')
    await p.getByLabel('NIF').fill('B12345674')
    await boton('Crear la empresa').click()
    await expect(p).toHaveURL(/\/inicio/)
    base = p.url().replace(/\/inicio.*/, '')
  })

  await test.step('el alquiler: proveedor nuevo, retención y total', async () => {
    await p.getByRole('navigation', { name: 'Menú principal' }).getByRole('link', { name: 'Compras' }).click()
    await expect(p.getByRole('heading', { name: 'Aún no hay gastos' })).toBeVisible()
    await accesible(p)
    await p.getByRole('link', { name: 'Nuevo gasto' }).click()
    await p.getByRole('combobox', { name: 'Proveedor' }).fill('Casa Sol')
    await p.getByRole('option', { name: 'Crear proveedor nuevo' }).click()
    await dialogo.getByLabel('NIF').fill('12345678Z')
    await dialogo.getByLabel('Tipo').selectOption('autonomo')
    await dialogo.getByRole('button', { name: 'Crear el proveedor' }).click()
    await expect(dialogo).toHaveCount(0)
    await expect(p.getByRole('combobox', { name: 'Proveedor' })).toHaveValue('Casa Sol')
    await p.getByLabel('Número de la factura').fill('A-1')
    await cuenta('alquiler', /Arrendamientos/)
    await p.getByLabel('Retención de IRPF').selectOption('irpf19')
    await p.getByLabel('Total del documento').fill('816')
    // Con el total basta: la base, el IVA y la retención salen solos
    await expect(p.getByLabel('Importe sin IVA')).toHaveValue('800,00')
    await expect(p.getByLabel('IVA en euros')).toHaveValue('168,00')
    await expect(p.getByLabel('Retención en euros')).toHaveValue('152,00')
    await expect(p.getByText('Cuadra con el total')).toBeVisible()
    await guardado()
    await expect(p).toHaveURL(/gastos\/[0-9a-f-]{36}$/)
    await accesible(p)
    await foto(p, '01-editor')
    await p.getByLabel('Total del documento').fill('820')
    await p.getByLabel('Importe sin IVA').fill('800')
    await expect(p.getByText('Faltan 4,00 € para llegar al total de 820,00 €.')).toBeVisible()
    await boton('Confirmar').click()
    await expect(dialogo.getByText('No cuadra: faltan 4,00 €')).toBeVisible()
    await foto(p, '02-no-cuadra')
    await boton('Entendido').click()
    await p.getByLabel('Total del documento').fill('816')
    await boton('Confirmar').click()
    await expect(p.getByText(`Gasto G${AA}-0001 confirmado. Su asiento ya está hecho.`)).toBeVisible()
    await expect(p.getByRole('link', { name: '47510000' })).toBeVisible()
    await boton(/Por qué/).click()
    await boton('Explícamelo entero').click()
    await expect(dialogo.getByText('lo ingresas tú en Hacienda')).toBeVisible()
    await p.keyboard.press('Escape')
    await accesible(p)
    await foto(p, '03-ficha')
  })

  await test.step('pagarlo en dos veces', async () => {
    for (const [importe, aviso] of [['316', 'Guardado. Quedan 500,00 €.'], ['', 'Ya no queda nada pendiente']] as const) {
      await boton('Registrar un pago').click()
      if (importe) await dialogo.getByLabel('Importe').fill(importe)
      await dialogo.getByRole('button', { name: 'Guardar' }).click()
      await expect(p.getByText(aviso)).toBeVisible()
    }
    await expect(boton('Registrar un pago')).toHaveCount(0)
    await expect(p.getByText('Pagado', { exact: true })).toBeVisible()
  })

  await test.step('repetido: avisa, y hay que decir que no lo es', async () => {
    await p.getByRole('link', { name: 'Otro gasto' }).click()
    await expect(p.getByRole('combobox', { name: 'Tipo de gasto' })).toHaveValue(/Arrendamientos/)
    await expect(p.getByLabel('Retención de IRPF')).toHaveValue('irpf19')
    await p.getByLabel('Número de la factura').fill('a 1')
    await p.getByLabel('Total del documento').fill('816')
    await expect(p.getByText('Ya tienes una factura de este proveedor con ese número')).toBeVisible()
    await accesible(p)
    await foto(p, '04-repetido')
    await boton('Confirmar').click()
    await expect(dialogo.getByText('Parece repetido')).toBeVisible()
    await boton('Entendido').click()
    await boton('Enviar a la papelera').click()
    await dialogo.getByRole('button', { name: 'Enviar a la papelera' }).click()
    await expect(p).toHaveURL(/\/gastos$/)
  })

  await test.step('un tique, repartido en dos, sin descontar el IVA', async () => {
    await p.getByRole('link', { name: 'Nuevo ticket' }).click()
    await p.getByLabel('Total del documento').fill('36,30')
    await cuenta('comida', /Otros servicios/)
    await expect(p.getByText('Sin los datos fiscales de tu empresa')).toBeVisible()
    await boton('No descontar el IVA').click()
    await expect(p.getByText('Sin los datos fiscales de tu empresa')).toHaveCount(0)
    await p.getByLabel('Importe sin IVA').fill('20')
    await boton('Repartir en otra parte').click()
    await expect(p.getByLabel('Importe sin IVA').last()).toHaveValue('10,00')
    await p.getByLabel('IVA que descuentas', { exact: true }).last().selectOption('0')
    await cuenta('publicidad', /Publicidad/)
    // Sin grupos creados no se habla de etiquetas
    await expect(boton(/etiquetas/i)).toHaveCount(0)
    await expect(p.getByText('Cuadra con el total')).toBeVisible()
    await foto(p, '05-tique')
    await boton('Confirmar').click()
    await expect(p.getByText(`Gasto G${AA}-0002 confirmado y pagado.`)).toBeVisible()
    await expect(p.getByRole('link', { name: '62700000' })).toBeVisible()
  })

  await test.step('corregirlo conserva el número', async () => {
    await boton('Corregir').click()
    await dialogo.getByRole('button', { name: 'Corregir' }).click()
    await expect(p.getByRole('heading', { name: `Corregir el gasto G${AA}-0002` })).toBeVisible()
    await p.getByLabel('Notas internas').fill('Comida de la feria')
    await guardado()
    await boton('Confirmar').click()
    await expect(p.getByText(`Gasto G${AA}-0002 confirmado y pagado.`)).toBeVisible()
  })

  await test.step('inicio, buscador, historial y exportación', async () => {
    await p.goto(`${base}/inicio`)
    await expect(p.getByRole('heading', { name: 'Próximos pagos' })).toBeVisible()
    const csv = await p.request.get(`${base}/exportar?que=gastos`)
    expect(await csv.text()).toContain('Casa Sol;800,00;816,00;0,00')
    await p.keyboard.press('Control+k')
    await dialogo.getByRole('combobox').fill('A-1')
    await expect(dialogo.getByRole('option', { name: new RegExp(`G${AA}-0001`) })).toBeVisible()
    await p.keyboard.press('Escape')
    await p.goto(`${base}/ajustes/historial`)
    await expect(p.getByText('ha registrado un pago del').first()).toBeVisible()
    await expect(p.locator('main')).not.toContainText(/frases\.|campos\./)
  })

  await test.step('la empresa de ejemplo, en claro, oscuro y móvil', async () => {
    await abrirEjemplo(p)
    const ejemplo = p.url().replace(/\/inicio.*/, '')
    for (const [n, tema, ancho] of [['claro', 'light', 1280], ['oscuro', 'dark', 1280], ['movil', 'light', 390]] as const) {
      await p.emulateMedia({ colorScheme: tema })
      await p.setViewportSize({ width: ancho, height: 850 })
      for (const [que, ruta] of [['inicio', '/inicio'], ['lista', '/compras/gastos'], ['nuevo', '/compras/gastos/nuevo']] as const) {
        await p.goto(ejemplo + ruta)
        await accesible(p)
        expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${que} ${n}`).toBe(true)
        await foto(p, `1-${que}-${n}`)
      }
      await p.goto(`${ejemplo}/compras/gastos?q=Gil`)
      await p.getByRole('link', { name: 'Taller Hermanos Gil SL' }).first().click()
      await expect(p.getByText('IVA que no descuentas')).toBeVisible()
      await accesible(p)
      expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `ficha ${n}`).toBe(true)
      await foto(p, `1-ficha-${n}`)
    }
  })
  expect(errores).toEqual([])
})
