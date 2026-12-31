import Link from 'next/link'
import { Fragment } from 'react'
import { fecha } from '@/modulos/dinero/fechas'
import { RUTA_PREVIO, type ClasePrevio } from '@/modulos/previos/tipos'
import { t } from '@/textos'

type Origen = { id: string; clase: ClasePrevio; codigo: string | null; fecha: string }

/** De qué presupuesto, pedido o albaranes sale un documento. Con `aviso`, encima de un borrador y diciendo qué se puede hacer. */
export function VieneDe({ origenes, empresaId, aviso }: { origenes: Origen[]; empresaId: string; aviso?: boolean }) {
  if (!origenes.length) return null
  const enlaces = origenes.map((o, i) => <Fragment key={o.id}>{i > 0 && ', '}<Link href={`/e/${empresaId}/ventas/${RUTA_PREVIO[o.clase]}/${o.id}`} title={fecha(o.fecha)} className="font-semibold whitespace-nowrap text-principal underline">{t(`clases.${o.clase}`)} {o.codigo}</Link></Fragment>)
  return aviso ? <p role="note" className="rounded-xl bg-tinte px-4 py-3 text-sm">{t('previos.vieneDe')}: {enlaces}. {t('previos.parcial')}</p> : <>{enlaces}</>
}
