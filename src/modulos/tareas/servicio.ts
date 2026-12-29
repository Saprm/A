import { PgBoss } from 'pg-boss'
import { entorno } from '@/config/entorno'
import { copiaDelDia } from '@/modulos/copias/servicio'

const COLA = 'copia-del-dia'
const global_ = globalThis as unknown as { cuadraTareas?: Promise<void> }

async function iniciar() {
  const boss = new PgBoss({ connectionString: entorno.bd, schema: 'pgboss', createSchema: false, max: 2 })
  boss.on('error', (e) => console.error('Tareas programadas:', e.message))
  await boss.start()
  await boss.createQueue(COLA, { policy: 'exclusive', retryLimit: 0, expireInSeconds: 3600 })
  await boss.work(COLA, async () => {
    const c = await copiaDelDia()
    if (c) console.log(`Copia del día hecha: ${c.archivo}`)
  })
  // Se revisa cada hora: si el PC estaba apagado, la copia se hace al encenderlo
  await boss.schedule(COLA, '15 * * * *', null, { tz: 'Europe/Madrid' })
  await boss.send(COLA)
}

export const iniciarTareas = () => (global_.cuadraTareas ??= iniciar().catch((e) => {
  global_.cuadraTareas = undefined
  console.error('No se han podido iniciar las tareas programadas:', e.message)
}))
