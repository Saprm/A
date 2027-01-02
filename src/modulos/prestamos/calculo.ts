import { D, redondear, sumar } from '@/modulos/dinero/calculo'
import { sumarMeses } from '@/modulos/dinero/fechas'

export type CuotaCalculada = { numero: number; fecha: string; capital: bigint; interes: bigint; /** Lo que queda por devolver después de pagarla. */ pendiente: bigint }
type Datos = { /** Lo que falta por devolver. */ pendiente: bigint; /** Interés anual, en tanto por ciento. */ tipo: string; cuotas: number; /** Fecha de la primera. */ primera: string; cada: number; /** Las primeras en las que solo se pagan intereses. */ carencia?: number; /** Número de la primera, al volver a calcular. */ numero?: number }

/** Cuotas iguales, como casi todos los préstamos: cada vez menos intereses y más capital. La última recoge los céntimos. */
export function cuadroPrestamo({ pendiente, tipo, cuotas, primera, cada, carencia = 0, numero = 1 }: Datos): CuotaCalculada[] {
  const r: CuotaCalculada[] = [], tanto = new D(tipo).times(cada).div(1200), pagan = cuotas - carencia
  const cuota = tanto.isZero() ? redondear(new D(pendiente.toString()).div(pagan)) : redondear(new D(pendiente.toString()).times(tanto).div(new D(1).minus(tanto.plus(1).pow(-pagan))))
  let queda = pendiente
  for (let i = 0; i < cuotas; i++) {
    const interes = redondear(tanto.times(queda.toString())), toca = i < carencia ? 0n : cuota - interes
    const capital = i === cuotas - 1 || toca > queda ? queda : toca
    queda -= capital
    r.push({ numero: numero + i, fecha: sumarMeses(primera, i * cada), capital, interes, pendiente: queda })
  }
  return r
}

/** Lo que vence en los doce meses siguientes a un día es deuda a corto plazo. El resto, a largo. */
export function cortoYLargo(pendientes: { fecha: string; capital: bigint }[], dia: string) {
  const limite = sumarMeses(dia, 12), corto = sumar(pendientes.filter((x) => x.fecha <= limite).map((x) => x.capital))
  return { corto, largo: sumar(pendientes.map((x) => x.capital)) - corto }
}
