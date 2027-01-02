import { AsientoTabla } from '@/componentes/asiento'
import { Titulo } from '@/componentes/pagina'
import { Aviso } from '@/componentes/ui'
import { datosApertura } from '@/modulos/contabilidad/apertura'
import { cuentasParaElegir } from '@/modulos/contabilidad/manuales'
import { explicaciones } from '@/modulos/contabilidad/servicio'
import { aEuros, paraEditar } from '@/modulos/dinero/calculo'
import { hoy } from '@/modulos/dinero/fechas'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { Saldos } from './pegar'

export const metadata = { title: t('saldos.titulo') }

export default async function SaldosIniciales({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params, { contexto } = await exigirArea(empresaId, 'contabilidad', 'cambiar'), d = await datosApertura(contexto), a = d.asiento
  const cifra = (x: bigint) => (x ? paraEditar(aEuros(x), 2) : '')
  return (
    <>
      <Titulo titulo={t('saldos.titulo')} texto={t('saldos.texto')} ayuda={t('saldos.ayuda')} />
      {a?.cerrado ? <><Aviso tono="aviso">{t('saldos.cerrado')}</Aviso><AsientoTabla a={a} empresaId={empresaId} porque={(await explicaciones(contexto, [a])).get(a.id)!} /></> : <>
        {a && <Aviso tono="correcto">{t('saldos.hecho')}</Aviso>}
        <Saldos key={a?.id ?? ''} empresaId={empresaId} hecha={a?.id ?? null} fecha={a?.fecha ?? `${(d.primero ?? hoy()).slice(0, 4)}-01-01`} apuntes={a?.apuntes.map((x) => ({ cuenta: x.cuenta, debe: cifra(x.debe), haber: cifra(x.haber) })) ?? []} cuentas={await cuentasParaElegir(contexto)} longitud={d.longitud} oficiales={d.oficiales} /></>}
    </>
  )
}
