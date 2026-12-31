import { and, eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { entorno } from '@/config/entorno'
import { bd, cerrarBd, codigoError, conEmpresa, conUsuario } from '@/db/conexion'
import { empresas, historial, miembros, usuarios, type Rol } from '@/db/esquema'
import { conDueno } from '@/db/migrar'
import type { DatosEmpresa } from '@/modulos/empresas/esquema'
import { crearEmpresa, editarEmpresa, enviarAPapelera, listarEmpresas, listarPapelera, obtenerEmpresa, recuperarEmpresa } from '@/modulos/empresas/servicio'
import { listarHistorial } from '@/modulos/historial/servicio'
import { SinPermiso } from '@/modulos/permisos/calculo'
import es from '@/textos/es.json'
import { anadirMiembro, cambiarRol, crearPropietario, listarMiembros, quitarMiembro, UltimoAdministrador, YaExiste } from '@/modulos/usuarios/servicio'

const datos = (razonSocial: string): DatosEmpresa => ({ tipo: 'sl', razonSocial, nombreComercial: null, nif: null, direccion: null, codigoPostal: null, municipio: null, provincia: null, email: null, telefono: null })
const ctx = (usuarioId: string, empresaId: string) => ({ usuarioId, empresaId, origen: 'web' as const })
const web = (usuarioId: string) => ({ usuarioId, origen: 'web' as const })

let ana: string, luis: string, A: string, B: string
const idDe = async (email: string) => (await bd().select().from(usuarios).where(eq(usuarios.email, email)))[0]!.id
const codigo = (p: Promise<unknown>) => p.then(() => 'sin error', codigoError)

beforeAll(async () => {
  // La base de datos se comparte con las demás pruebas, que pueden ir antes: quizá ya haya propietaria
  const [p] = await bd().select().from(usuarios).where(eq(usuarios.esPropietario, true))
  const eva = p?.id ?? await crearPropietario({ nombre: 'Eva', email: 'eva@prueba.es', clave: 'una clave larga' })
  // Ana y Luis entran por una empresa puente y salen: cada una se queda solo con la suya
  const puente = await crearEmpresa(web(eva), datos('Puente SL'))
  const alta = async (nombre: string, email: string) => {
    await anadirMiembro(ctx(eva, puente), { nombre, email, rol: 'administrador' })
    const id = await idDe(email)
    await quitarMiembro(ctx(eva, puente), id)
    return id
  }
  ana = await alta('Ana', 'ana@prueba.es')
  luis = await alta('Luis', 'luis@prueba.es')
  A = await crearEmpresa(web(ana), datos('Empresa A SL'))
  B = await crearEmpresa(web(luis), datos('Empresa B SL'))
})
afterAll(cerrarBd)

describe('separación entre empresas', () => {
  it('cada persona ve solo las suyas', async () => {
    expect((await listarEmpresas(web(luis))).map((e) => e.razonSocial)).toEqual(['Empresa B SL'])
    expect((await listarEmpresas(web(ana))).map((e) => e.razonSocial)).toEqual(['Empresa A SL'])
    expect(await obtenerEmpresa(ctx(luis, A))).toBeNull()
    expect(await obtenerEmpresa(ctx(luis, 'no-es-un-id'))).toBeNull()
  })

  it('los servicios no dejan leer ni cambiar la ajena', async () => {
    await expect(listarMiembros(ctx(luis, A))).rejects.toThrow(SinPermiso)
    await expect(editarEmpresa(ctx(luis, A), datos('Robada'))).rejects.toThrow(SinPermiso)
    await expect(enviarAPapelera(ctx(luis, A))).rejects.toThrow(SinPermiso)
    await expect(anadirMiembro(ctx(luis, A), { nombre: 'Luis', email: 'luis@prueba.es', rol: 'administrador' })).rejects.toThrow(SinPermiso)
    expect((await listarHistorial(ctx(luis, A))).filas).toEqual([])
  })

  it('la base de datos tampoco, aunque un servicio olvidara filtrar', async () => {
    for (const c of [ctx(luis, A), ctx(luis, B)]) {
      await conEmpresa(c, async (tx) => {
        expect((await tx.select().from(empresas)).map((e) => e.id)).toEqual([B])
        expect((await tx.select().from(miembros)).every((m) => m.empresaId === B)).toBe(true)
        expect((await tx.select().from(historial)).every((h) => h.empresaId === B)).toBe(true)
        expect((await tx.update(empresas).set({ razonSocial: 'X' }).where(eq(empresas.id, A)).returning())).toEqual([])
        expect((await tx.delete(miembros).where(eq(miembros.empresaId, A)).returning())).toEqual([])
      })
    }
    expect(await codigo(conEmpresa(ctx(luis, A), (tx) => tx.insert(miembros).values({ empresaId: A, usuarioId: luis, rol: 'administrador' })))).toBe('42501')
    expect(await codigo(conEmpresa(ctx(luis, B), (tx) => tx.insert(miembros).values({ empresaId: A, usuarioId: luis, rol: 'administrador' })))).toBe('42501')
  })

  it('con varias empresas, solo se ven los datos de la abierta', async () => {
    await conEmpresa(ctx(ana, A), async (tx) => {
      expect(new Set((await tx.select().from(historial)).map((h) => h.empresaId))).toEqual(new Set([A]))
    })
  })

  it('no se puede mover un acceso a otra empresa', async () => {
    expect(await codigo(conEmpresa(ctx(luis, B), (tx) => tx.update(miembros).set({ empresaId: A })))).toBe('42501')
  })

  it('sin persona no se ve nada', async () => {
    expect(await bd().select().from(empresas)).toEqual([])
    expect(await bd().select().from(miembros)).toEqual([])
    expect(await bd().select().from(historial)).toEqual([])
  })

  it('la persona y la empresa no pasan de una operación a la siguiente', async () => {
    await conEmpresa(ctx(ana, A), (tx) => tx.select().from(empresas))
    const r = await Promise.all(Array.from({ length: 30 }, () => bd().select().from(empresas)))
    expect(r.flat()).toEqual([])
  })

  it('el programa no puede quitarse los límites', async () => {
    const { rows } = await bd().execute(sql`select rolsuper, rolbypassrls, rolcreatedb, rolcreaterole from pg_roles where rolname = current_user`)
    expect(rows[0]).toEqual({ rolsuper: false, rolbypassrls: false, rolcreatedb: false, rolcreaterole: false })
    expect(await codigo(bd().execute(sql`alter table empresas disable row level security`))).toBe('42501')
    expect(await codigo(bd().execute(sql`set role cuadra_dueno`))).toBe('42501')
  })

  it('toda tabla con empresa tiene política de filas e historial', async () => {
    await conDueno(entorno.bdDueno, async (c) => {
      const { rows } = await c.query(`
        select c.relname as tabla, c.relrowsecurity as filas,
          exists (select 1 from pg_policy p where p.polrelid = c.oid) as politica,
          exists (select 1 from pg_trigger t join pg_proc f on f.oid = t.tgfoid where t.tgrelid = c.oid and f.proname = 'registrar_historial') as historial
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'
          and (c.relname = 'empresas' or exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'empresa_id'))`)
      expect(rows.length).toBeGreaterThanOrEqual(3)
      // Sin historial solo las que se escriben una vez y no cambian, y los contadores
      const sinHistorial = ['historial', 'contadores', 'envios', 'asientos', 'apuntes', 'vencimientos', 'registros_facturacion', 'eventos_facturacion']
      for (const r of rows) expect(r, r.tabla).toEqual({ tabla: r.tabla, filas: true, politica: true, historial: !sinHistorial.includes(r.tabla) })
      // Y su frase en español para la pantalla de historial
      for (const { tabla } of rows.filter((r) => r.historial)) for (const a of ['crear', 'cambiar']) expect(es.frases, tabla).toHaveProperty(`${tabla}_${a}`)
    })
  })
})

describe('roles', () => {
  const roles: Rol[] = ['contable', 'comercial', 'empleado', 'asesor']
  it.each(roles)('%s no toca ajustes, usuarios ni historial', async (rol) => {
    const email = `${rol}@prueba.es`
    const { clave } = await anadirMiembro(ctx(ana, A), { nombre: rol, email, rol })
    expect(clave).toMatch(/^[a-z2-9]{4}(-[a-z2-9]{4}){3}$/)
    const c = ctx(await idDe(email), A)
    expect((await obtenerEmpresa(c))?.rol).toBe(rol)
    await expect(editarEmpresa(c, datos('X'))).rejects.toThrow(SinPermiso)
    await expect(listarMiembros(c)).rejects.toThrow(SinPermiso)
    await expect(cambiarRol(c, c.usuarioId, 'administrador')).rejects.toThrow(SinPermiso)
    expect((await listarHistorial(c)).filas).toEqual([])
    // Y directamente contra la base de datos
    await conEmpresa(c, async (tx) => {
      expect(await tx.update(miembros).set({ rol: 'administrador' }).where(eq(miembros.usuarioId, c.usuarioId)).returning()).toEqual([])
    })
  })

  it('una misma persona puede tener otro rol en otra empresa', async () => {
    const { clave } = await anadirMiembro(ctx(luis, B), { nombre: 'Ana', email: 'ana@prueba.es', rol: 'asesor' })
    expect(clave).toBeNull()
    expect((await obtenerEmpresa(ctx(ana, A)))?.rol).toBe('administrador')
    expect((await obtenerEmpresa(ctx(ana, B)))?.rol).toBe('asesor')
    await expect(anadirMiembro(ctx(luis, B), { nombre: 'Ana', email: 'ana@prueba.es', rol: 'asesor' })).rejects.toThrow(YaExiste)
  })

  it('la empresa no se queda sin administrador, ni con dos cambios a la vez', async () => {
    await expect(quitarMiembro(ctx(luis, B), luis)).rejects.toThrow(UltimoAdministrador)
    await expect(cambiarRol(ctx(luis, B), luis, 'contable')).rejects.toThrow(UltimoAdministrador)
    await cambiarRol(ctx(luis, B), ana, 'administrador')
    const r = await Promise.allSettled([cambiarRol(ctx(ana, B), ana, 'asesor'), cambiarRol(ctx(luis, B), luis, 'asesor')])
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
  })

  it('solo hay una persona propietaria', async () => {
    await expect(crearPropietario({ nombre: 'Otra', email: 'otra@prueba.es', clave: 'una clave larga' })).rejects.toThrow(YaExiste)
    expect(await codigo(bd().update(usuarios).set({ esPropietario: true }).where(eq(usuarios.id, luis)))).toBe('23505')
  })
})

describe('historial', () => {
  it('guarda quién, el valor anterior y el nuevo, y desde dónde', async () => {
    await editarEmpresa(ctx(ana, A), { ...datos('Empresa A SL'), telefono: '600000000' })
    const [f] = (await listarHistorial(ctx(ana, A))).filas
    expect(f).toMatchObject({ usuarioId: ana, usuarioNombre: 'Ana', origen: 'web', accion: 'cambiar', entidad: 'empresas', cambios: { telefono: { antes: null, despues: '600000000' } } })
    expect(Object.keys(f!.cambios)).toEqual(['telefono'])
  })

  it('guardar sin cambios no ensucia el historial', async () => {
    const antes = (await listarHistorial(ctx(ana, A))).filas.length
    await editarEmpresa(ctx(ana, A), { ...datos('Empresa A SL'), telefono: '600000000' })
    expect((await listarHistorial(ctx(ana, A))).filas).toHaveLength(antes)
  })

  it('nadie lo edita, lo borra ni lo inventa', async () => {
    const c = ctx(ana, A)
    expect(await codigo(conEmpresa(c, (tx) => tx.update(historial).set({ descripcion: 'x' })))).toBe('42501')
    expect(await codigo(conEmpresa(c, (tx) => tx.delete(historial)))).toBe('42501')
    expect(await codigo(conEmpresa(c, (tx) => tx.insert(historial).values({ empresaId: A, origen: 'web', accion: 'crear', entidad: 'x', entidadId: 'x', cambios: {} })))).toBe('42501')
    await conDueno(entorno.bdDueno, async (d) => {
      for (const q of ['update historial set descripcion = null', 'delete from historial', 'truncate historial']) expect(await codigo(d.query(q))).toBe('CU002')
    })
  })

  it('si la operación falla no queda ni el cambio ni su historial', async () => {
    const antes = (await listarHistorial(ctx(ana, A))).filas.length
    await expect(conEmpresa(ctx(ana, A), async (tx) => {
      await tx.update(empresas).set({ razonSocial: 'A medias' }).where(eq(empresas.id, A))
      throw new Error('fallo')
    })).rejects.toThrow('fallo')
    expect((await obtenerEmpresa(ctx(ana, A)))?.razonSocial).toBe('Empresa A SL')
    expect((await listarHistorial(ctx(ana, A))).filas).toHaveLength(antes)
  })
})

it('la papelera conserva la empresa y se recupera', async () => {
  await enviarAPapelera(ctx(ana, A))
  expect((await listarEmpresas(web(ana))).map((e) => e.id)).not.toContain(A)
  expect((await listarPapelera(web(ana))).map((e) => e.id)).toContain(A)
  expect(await codigo(conUsuario(web(ana), (tx) => tx.delete(empresas).where(and(eq(empresas.id, A)))))).toBe('42501')
  await recuperarEmpresa(ctx(ana, A))
  expect((await listarEmpresas(web(ana))).map((e) => e.id)).toContain(A)
})
