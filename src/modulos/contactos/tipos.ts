import { PAISES } from '../paises'

// Aparte del esquema de la base de datos, para poder usarlos en el navegador
export const TIPOS_CAMPO = ['texto', 'numero', 'fecha'] as const
export type TipoCampo = (typeof TIPOS_CAMPO)[number]
/** Dirección de entrega, tal como se dio en el documento. */
export type Entrega = { nombre: string; direccion: string; codigoPostal: string | null; municipio: string; provincia: string | null; pais: string }
export const enUnaLinea = (d: Pick<Entrega, 'direccion' | 'codigoPostal' | 'municipio' | 'provincia' | 'pais'>) => [d.direccion, [d.codigoPostal, d.municipio].filter(Boolean).join(' '), d.provincia !== d.municipio ? d.provincia : null, d.pais === 'ES' ? null : PAISES[d.pais]].filter(Boolean).join(', ')
