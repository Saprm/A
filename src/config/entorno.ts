import path from 'node:path'
import dotenv from 'dotenv'

// CUADRA_ENV permite usar otro archivo de configuración (las pruebas usan el suyo).
export const archivoEntorno = path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.CUADRA_ENV || '.env')
dotenv.config({ path: archivoEntorno, quiet: true })

function obligatoria(nombre: string): string {
  const valor = process.env[nombre]
  if (!valor) throw new Error(`Falta ${nombre} en la configuración. Ejecuta: npm run bd:preparar`)
  return valor
}

/** Se lee al usarse, para que compilar no necesite configuración. */
export const entorno = {
  get bd() { return obligatoria('DATABASE_URL') },
  get bdDueno() { return obligatoria('DATABASE_URL_DUENO') },
  get secreto() { return obligatoria('BETTER_AUTH_SECRET') },
  get url() { return process.env.APP_URL || 'http://localhost:3000' },
  get datos() { return path.resolve(/* turbopackIgnore: true */ obligatoria('DATOS_DIR')) },
  get claveCopias() { return obligatoria('COPIAS_CLAVE') },
  /** Versión de prueba en internet: sin datos reales, sin copias y con dos pasos obligatorios. */
  get demostracion() { return process.env.CUADRA_DEMOSTRACION === '1' },
  get pgBin() { return process.env.PG_BIN || '' },
}
