import { cookies } from 'next/headers'
import type { ReactNode } from 'react'
import { Armazon } from '@/componentes/armazon'
import { entorno } from '@/config/entorno'
import { listarEmpresas } from '@/modulos/empresas/servicio'
import { puedeGastos, puedeTodo, puedeVer } from '@/modulos/permisos/calculo'
import { contextoUsuario, exigirEmpresa, exigirUsuario } from '@/modulos/sesion/servicio'

/** Cabecera y menú, con o sin empresa abierta. */
export async function Marco({ children, empresaId }: { children: ReactNode; empresaId?: string }) {
  const usuario = await exigirUsuario()
  const abierta = empresaId ? await exigirEmpresa(empresaId) : undefined
  const nombre = (e: { nombreComercial: string | null; razonSocial: string }) => e.nombreComercial ?? e.razonSocial
  const empresas = (await listarEmpresas(await contextoUsuario())).map((e) => ({ id: e.id, nombre: nombre(e) }))
  return (
    <Armazon usuario={{ nombre: usuario.name, copias: !!usuario.esPropietario && !entorno.demostracion }} demostracion={entorno.demostracion} empresas={empresas}
      empresa={abierta && { id: abierta.empresa.id, nombre: nombre(abierta.empresa), administra: puedeTodo(abierta.rol, 'ajustes'), ejemplo: abierta.empresa.esEjemplo, simple: abierta.empresa.modo === 'simplificada', ve: { ventas: puedeVer(abierta.rol, 'ventas'), productos: puedeVer(abierta.rol, 'productos'), contabilidad: puedeVer(abierta.rol, 'contabilidad'), gastos: puedeGastos(abierta.rol, 'ver') }, crea: { ventas: puedeTodo(abierta.rol, 'ventas'), productos: puedeTodo(abierta.rol, 'productos'), gastos: puedeGastos(abierta.rol, 'cambiar'), contabilidad: puedeTodo(abierta.rol, 'contabilidad') } }}
      plegado={(await cookies()).get('menu')?.value === 'plegado'}>
      {children}
    </Armazon>
  )
}
