import { cerrarBd } from '@/db/conexion'
import { hacerCopia } from '@/modulos/copias/servicio'

const c = await hacerCopia('manual')
console.log(`Copia hecha y comprobada: ${c.ruta}`)
if (c.segunda === 'error') console.error('Aviso: no se ha podido guardar en la segunda ubicación.')
if (c.segunda === 'sin_configurar') console.log('Aviso: no hay segunda ubicación configurada.')
await cerrarBd()
