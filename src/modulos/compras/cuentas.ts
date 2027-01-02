/** Dónde puede ir una compra: gastos, bienes que duran años, fianzas, anticipos y gastos pagados por adelantado. */
export const ADMITIDA = /^(?:2(?![89])|6|407|480|56[567])/
/** Para quien no conoce las cuentas: palabras de todos los días que llevan a la suya. Son propuestas, la persona elige. */
const PALABRAS: Record<string, string> = {
  600: 'mercancia genero stock reventa proveedor', 601: 'materia prima', 602: 'envases embalajes cajas repuestos consumibles', 607: 'subcontrata subcontratar',
  621: 'alquiler local nave oficina renting licencia', 622: 'reparacion arreglo mantenimiento taller averia', 623: 'gestoria asesoria abogado notario autonomo profesional disenador consultor',
  624: 'transporte mensajeria envio portes paqueteria', 625: 'seguro poliza', 626: 'banco comision tpv datafono', 627: 'publicidad anuncio marketing folletos web',
  628: 'luz agua gas electricidad gasolina gasoil combustible telefono internet movil', 629: 'viaje tren avion taxi hotel restaurante comida parking peaje papeleria oficina telefono internet movil programa software suscripcion limpieza',
  631: 'tasa impuesto ibi basura circulacion tributo', 649: 'formacion curso', 662: 'interes prestamo', 669: 'financiero', 678: 'multa sancion recargo',
  // La del propio autónomo: solo se ofrece a los autónomos
  '642a': 'autonomo autonomos reta cuota seguridad social',
  206: 'programa software licencia', 211: 'local nave oficina edificio', 213: 'maquina maquinaria', 214: 'herramienta', 215: 'instalacion', 216: 'mueble mesa silla estanteria', 217: 'ordenador portatil impresora movil servidor', 218: 'coche furgoneta moto vehiculo camion',
}
/** Las de todos los días, para quien abre el buscador sin escribir nada. */
export const USUALES = ['642a', '600', '621', '628', '629', '623', '622', '625', '627']

const sinTildes = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export type OpcionCuenta = { codigo: string; nombre: string; /** Código en el cuadro oficial, si sale de él. */ raiz?: string; usos: number }

/** Primero las que ya usa la empresa. Cada palabra escrita tiene que estar en el código, el nombre o las palabras de la cuenta. */
export function buscarCuentas(todas: OpcionCuenta[], q: string, tope = 8): OpcionCuenta[] {
  const partes = sinTildes(q).split(/\s+/).filter(Boolean)
  if (!partes.length) return [...todas.filter((x) => x.usos || USUALES.includes(x.raiz ?? ''))].sort((a, b) => b.usos - a.usos || USUALES.indexOf(a.raiz ?? '') - USUALES.indexOf(b.raiz ?? '')).slice(0, tope)
  const vale = (x: OpcionCuenta) => {
    const nombre = sinTildes(x.nombre), palabras = (PALABRAS[x.raiz ?? ''] ?? '').split(' ')
    let puntos = 0
    for (const p of partes) {
      if (/^\d+$/.test(p)) { if (!x.codigo.startsWith(p)) return 0; puntos += 5 } else if (palabras.some((w) => w.startsWith(p) || (w.length > 3 && p.startsWith(w)))) puntos += 4
      else if (nombre.split(/[\s,]+/).some((w) => w.startsWith(p))) puntos += 3
      else if (nombre.includes(p)) puntos += 1
      else return 0
    }
    return puntos
  }
  return todas.map((x) => ({ x, n: vale(x) })).filter(({ n }) => n > 0).sort((a, b) => b.n - a.n || b.x.usos - a.x.usos || a.x.codigo.localeCompare(b.x.codigo)).slice(0, tope).map(({ x }) => x)
}

/** Palabras que aparecen en el propio documento y dicen de qué es. Menos que las de buscar: «teléfono» o «web» están en cualquier membrete. */
const PISTAS: [string, RegExp][] = [
  ['621', /alquiler|arrendamiento|renting/g], ['628', /kwh|electricidad|energia electrica|gasoleo|gasolina|gasoil|diesel|sin plomo|carburante|estacion de servicio|suministro de agua|gas natural|fibra optica|linea movil/g],
  ['625', /poliza|prima de seguro|aseguradora/g], ['623', /asesoria|gestoria|honorarios|notaria|abogad|procurador|consultoria/g], ['624', /mensajeria|paqueteria|transportes|portes/g], ['622', /reparacion|taller|mano de obra|recambio|mantenimiento/g],
  ['627', /publicidad|campana publicitaria|folletos|carteles/g], ['629', /restaurante|cafeteria|menu del dia|comensales|hotel|habitacion|parking|aparcamiento|peaje|autopista|papeleria|toner|taxi|billete/g],
]
/** La cuenta que más se parece a lo que dice el documento. Es solo una propuesta: queda marcada para que la persona la mire. */
export function adivinarCuenta(texto: string) {
  const x = sinTildes(texto)
  return PISTAS.map(([cuenta, r]) => ({ cuenta, n: new Set(x.match(r)).size })).filter(({ n }) => n).sort((a, b) => b.n - a.n)[0]?.cuenta ?? null
}
