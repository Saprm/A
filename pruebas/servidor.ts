import { prepararPruebas } from './preparar'

// Base de datos vacía y programa ya compilado, con las mismas piezas que en uso real
const parte = Number(process.env.PARTE)
const { v } = await prepararPruebas(process.env.CUADRA_ENV!, parte ? `cuadra_paso${parte}` : 'cuadra_recorridos', Number(process.env.PUERTO))
Object.assign(process.env, v, { CUADRA_SIN_TAREAS: '1' })
await import('../scripts/arrancar')
