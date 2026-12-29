// Aparte del esquema de la base de datos, para poder usarlos en el navegador
export const TIPOS_EMPRESA = ['sl', 'sa', 'autonomo'] as const
export const ROLES = ['administrador', 'contable', 'comercial', 'empleado', 'asesor'] as const
export type TipoEmpresa = (typeof TIPOS_EMPRESA)[number]
export type Rol = (typeof ROLES)[number]
