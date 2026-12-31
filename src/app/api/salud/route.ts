import { sql } from 'drizzle-orm'
import { bd } from '@/db/conexion'

export const dynamic = 'force-dynamic'

/** Para el acceso directo de estado y para comprobar una actualización. */
export async function GET() {
  try {
    await bd().execute(sql`select 1 from empresas limit 1`)
    return Response.json({ programa: 'cuadra', estado: 'en marcha', pid: process.pid, version: process.env.RENDER_GIT_COMMIT?.slice(0, 7) })
  } catch {
    return Response.json({ programa: 'cuadra', estado: 'sin base de datos' }, { status: 503 })
  }
}
