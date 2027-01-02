// Aparte del servicio, para poder usarlos en el navegador
/**
 * Coeficiente máximo y años máximos de cada clase de bien. Fuentes en docs/NORMATIVA.md:
 * `lis`, artículo 12.1.a de la Ley 27/2014; `irpf`, tabla simplificada de la Orden de 27 de marzo de 1998.
 * La cuenta es la del cuadro oficial. Un terreno no se amortiza.
 */
type Tabla = [porcentaje: number, anios: number]
type Ficha = { cuenta: string; lis: Tabla; irpf: Tabla }
export const TIPOS_ACTIVO = ['maquinaria', 'mobiliario', 'informatica', 'electronica', 'instalaciones', 'utiles', 'vehiculo', 'camion', 'carretilla', 'programas', 'local', 'nave', 'almacen', 'terreno', 'otro'] as const
export type TipoActivo = (typeof TIPOS_ACTIVO)[number]
export const FICHAS: Record<TipoActivo, Ficha> = {
  maquinaria: { cuenta: '213', lis: [12, 18], irpf: [12, 18] },
  mobiliario: { cuenta: '216', lis: [10, 20], irpf: [10, 20] },
  informatica: { cuenta: '217', lis: [25, 8], irpf: [26, 10] },
  electronica: { cuenta: '219', lis: [20, 10], irpf: [10, 20] },
  instalaciones: { cuenta: '215', lis: [10, 20], irpf: [10, 20] },
  utiles: { cuenta: '214', lis: [25, 8], irpf: [30, 8] },
  vehiculo: { cuenta: '218', lis: [16, 14], irpf: [16, 14] },
  camion: { cuenta: '218', lis: [20, 10], irpf: [16, 14] },
  carretilla: { cuenta: '218', lis: [10, 20], irpf: [16, 14] },
  programas: { cuenta: '206', lis: [33, 6], irpf: [26, 10] },
  local: { cuenta: '211', lis: [2, 100], irpf: [3, 68] },
  nave: { cuenta: '211', lis: [3, 68], irpf: [3, 68] },
  almacen: { cuenta: '211', lis: [7, 30], irpf: [3, 68] },
  terreno: { cuenta: '210', lis: [0, 0], irpf: [0, 0] },
  otro: { cuenta: '219', lis: [10, 20], irpf: [10, 20] },
}
export const tablaDe = (tipoEmpresa: string) => (tipoEmpresa === 'autonomo' ? 'irpf' : 'lis') as 'irpf' | 'lis'
/** La clase más corriente de cada cuenta, para proponerla al dar de alta lo comprado. */
export const tipoDeCuenta = (cuenta: string): TipoActivo => TIPOS_ACTIVO.find((x) => x !== 'electronica' && cuenta.startsWith(FICHAS[x].cuenta)) ?? 'otro'

export type MotivoBaja = 'venta' | 'baja'
/** Lo que se ha comprado y todavía no tiene ficha. */
export type SinFicha = { compraId: string; codigo: string; proveedor: string; fecha: string; cuenta: string; nombreCuenta: string; concepto: string; valor: bigint }
