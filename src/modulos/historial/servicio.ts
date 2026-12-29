import { and, desc, eq, lt } from 'drizzle-orm'
import { conEmpresa, type Contexto } from '@/db/conexion'
import { historial } from '@/db/esquema'

export const POR_PAGINA = 50

/** Del más reciente al más antiguo. `antesDe` es el último id de la página anterior. */
export const listarHistorial = (c: Contexto, antesDe?: number) => conEmpresa(c, async (tx) => {
  const filas = await tx.select().from(historial)
    .where(and(eq(historial.empresaId, c.empresaId), antesDe ? lt(historial.id, antesDe) : undefined))
    .orderBy(desc(historial.id)).limit(POR_PAGINA + 1)
  return { filas: filas.slice(0, POR_PAGINA), hayMas: filas.length > POR_PAGINA }
})
