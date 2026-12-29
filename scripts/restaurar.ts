import { cerrarBd } from '@/db/conexion'
import { restaurar } from '@/modulos/copias/restaurar'

const archivo = process.argv[2]
if (!archivo) {
  console.error('Uso: npm run restaurar -- <archivo.cuadra>\nSi la copia es de otro ordenador, pon su clave de recuperación en la variable CUADRA_CLAVE.')
  process.exit(1)
}
try {
  const r = await restaurar(archivo, { clave: process.env.CUADRA_CLAVE, decir: console.log })
  console.log(`Restaurada la copia del ${r.fecha.toLocaleString('es-ES')}.`)
  console.log(`Los datos que había antes siguen guardados en la base de datos ${r.anterior}.`)
  if (r.reiniciar) console.log('Reinicia el programa para terminar.')
} catch (e) {
  console.error(`No se ha restaurado: ${(e as Error).message}`)
  process.exitCode = 1
}
await cerrarBd()
