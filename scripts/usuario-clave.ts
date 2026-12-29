import { cerrarBd } from '@/db/conexion'
import { restablecerClave } from '@/modulos/usuarios/servicio'

const email = process.argv[2]
const clave = email ? await restablecerClave(email) : null
if (!email) console.error('Uso: npm run usuario:clave -- persona@ejemplo.com')
else if (!clave) console.error('No hay nadie con ese email.')
else console.log(`Contraseña temporal: ${clave}\nAl entrar, el programa pedirá cambiarla.`)
process.exitCode = clave ? 0 : 1
await cerrarBd()
