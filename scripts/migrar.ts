import { entorno } from '@/config/entorno'
import { aplicarMigraciones, estadoMigraciones } from '@/db/migrar'
import { cerrarBd } from '@/db/conexion'
import { hacerCopia } from '@/modulos/copias/servicio'

const { aplicadas, pendientes } = await estadoMigraciones(entorno.bdDueno)
if (!pendientes) {
  console.log('La base de datos ya está al día.')
} else {
  if (aplicadas) {
    const c = await hacerCopia('antes_de_actualizar', { anotarEnBd: false })
    console.log(`Copia previa: ${c.ruta}`)
  }
  await aplicarMigraciones(entorno.bdDueno)
  console.log(`Base de datos actualizada (${pendientes} cambios).`)
}
await cerrarBd()
