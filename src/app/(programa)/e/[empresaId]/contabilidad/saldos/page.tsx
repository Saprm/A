import { AsientoTabla } from '@/componentes/asiento'
import { Titulo } from '@/componentes/pagina'
import { Aviso } from '@/componentes/ui'
import { datosApertura } from '@/modulos/contabilidad/apertura'
import { cuentasParaElegir } from '@/modulos/contabilidad/manuales'
import { inicioCompleta, saldosParaCompleta } from '@/modulos/contabilidad/modo'
import { explicaciones } from '@/modulos/contabilidad/servicio'
import { aEuros, paraEditar } from '@/modulos/dinero/calculo'
import { fecha, hoy } from '@/modulos/dinero/fechas'
import { exigirArea } from '@/modulos/sesion/servicio'
import { t } from '@/textos'
import { Saldos } from './pegar'

export const metadata = { title: t('saldos.titulo') }

export default async function SaldosIniciales({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params, { contexto, empresa } = await exigirArea(empresaId, 'contabilidad', 'cambiar'), d = await datosApertura(contexto), a = d.asiento
  const cifra = (x: bigint) => (x ? paraEditar(aEuros(x), 2) : '')
  if (empresa.modo === 'simplificada') {
    const dia = fecha(inicioCompleta()), suyos = await saldosParaCompleta(contexto), ya = a && a.fecha >= inicioCompleta() ? a.apuntes.map((x) => ({ cuenta: x.cuenta, debe: cifra(x.debe), haber: cifra(x.haber) })) : null
    return <><Titulo titulo={t('modo.saldosTitulo')} texto={t('modo.saldosTexto', { fecha: dia })} ayuda={t('modo.saldosAyuda')} /><Saldos pasar empresaId={empresaId} hecha={null} fecha={inicioCompleta()} apuntes={ya ?? suyos.map((x) => ({ cuenta: x.codigo, debe: cifra(x.saldo > 0n ? x.saldo : 0n), haber: cifra(x.saldo < 0n ? -x.saldo : 0n) }))} cuentas={await cuentasParaElegir(contexto)} longitud={d.longitud} oficiales={d.oficiales} /></>
  }
  return (
    <>
      <Titulo titulo={t('saldos.titulo')} texto={t('saldos.texto')} ayuda={t('saldos.ayuda')} />
      {a?.cerrado ? <><Aviso tono="aviso">{t('saldos.cerrado')}</Aviso><AsientoTabla a={a} empresaId={empresaId} porque={(await explicaciones(contexto, [a])).get(a.id)!} /></> : <>
        {a && <Aviso tono="correcto">{t('saldos.hecho')}</Aviso>}
        <Saldos key={a?.id ?? ''} empresaId={empresaId} hecha={a?.id ?? null} fecha={a?.fecha ?? `${(d.primero ?? hoy()).slice(0, 4)}-01-01`} apuntes={a?.apuntes.map((x) => ({ cuenta: x.cuenta, debe: cifra(x.debe), haber: cifra(x.haber) })) ?? []} cuentas={await cuentasParaElegir(contexto)} longitud={d.longitud} oficiales={d.oficiales} /></>}
    </>
  )
}
