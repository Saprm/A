import { spawn } from 'node:child_process'
import { entorno } from '@/config/entorno'
import { cerrarBd } from '@/db/conexion'
import { conDueno } from '@/db/migrar'
import { restaurar } from '@/modulos/copias/restaurar'
import { hacerCopia } from '@/modulos/copias/servicio'
import { arrancar, parar } from './servicio'

/** Ejecuta una orden y devuelve lo que escribe. Falla si la orden falla. */
function orden(programa: string, args: string[]): Promise<string> {
  return new Promise((bien, mal) => {
    const p = spawn(programa, args, { windowsHide: true })
    let salida = ''
    p.stdout.on('data', (d) => { salida += d })
    p.stderr.on('data', (d) => { salida += d })
    p.on('error', mal)
    p.on('exit', (c) => (c === 0 ? bien(salida.trim()) : mal(new Error(`${args.join(' ')}\n${salida.trim().slice(-3000)}`))))
  })
}
const git = (...a: string[]) => orden('git', a)
// npm se llama a través de Node: en Windows, npm es un .cmd y no se puede ejecutar directamente
const npm = (...a: string[]) => {
  if (!process.env.npm_execpath) throw new Error('Ejecútalo con: npm run actualizar')
  return orden(process.execPath, [process.env.npm_execpath, ...a])
}
/** Instala las piezas solo si cambian. Sin `npm ci`: en Windows no puede borrar las que este mismo programa está usando. */
async function montar(desde: string, hasta: string) {
  if (await git('diff', '--name-only', desde, hasta, '--', 'package-lock.json')) await npm('install', '--no-save')
  await npm('run', 'build')
}

const cambiosAplicados = () => conDueno(entorno.bdDueno, async (c) =>
  Number((await c.query('select count(*) as n from drizzle.__drizzle_migrations')).rows[0].n))

async function principal() {
  if (await git('status', '--porcelain', '--untracked-files=no')) throw new Error('Hay archivos del programa modificados a mano. No se actualiza para no perderlos.')
  await git('fetch', '--quiet')
  const antes = await git('rev-parse', 'HEAD')
  const nueva = await git('rev-parse', '@{upstream}')
  if (antes === nueva || !(await git('rev-list', `${antes}..${nueva}`))) return console.log('Ya tienes la última versión.')

  console.log('1/5 Copia de seguridad...')
  const copia = await hacerCopia('antes_de_actualizar')
  const estructura = await cambiosAplicados()
  console.log('2/5 Parando el programa...')
  await parar()
  try {
    console.log('3/5 Descargando y preparando la versión nueva...')
    await git('merge', '--ff-only', nueva)
    await montar(antes, nueva)
    console.log('4/5 Poniendo al día la base de datos y probando...')
    await npm('run', 'bd:migrar')
    await npm('test', '--', '--project', 'unidad')
    console.log('5/5 Arrancando...')
    await arrancar()
    console.log('Programa actualizado y en marcha.')
  } catch (e) {
    console.error(`La actualización ha fallado: ${(e as Error).message}\nVolviendo a la versión anterior...`)
    process.exitCode = 1
    await parar()
    await git('reset', '--hard', antes)
    await montar(nueva, antes)
    if ((await cambiosAplicados()) !== estructura) {
      console.error('Restaurando los datos de antes de actualizar...')
      await restaurar(copia.ruta)
    }
    await arrancar()
    console.error('Vuelves a tener la versión anterior, con todos tus datos.')
  }
}

try {
  await principal()
} catch (e) {
  console.error(`No se ha actualizado: ${(e as Error).message}`)
  process.exitCode = 1
}
await cerrarBd()
