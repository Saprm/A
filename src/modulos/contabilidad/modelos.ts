/**
 * Balance y cuenta de pérdidas y ganancias de pymes, con las cuentas que van en cada línea.
 * Tercera parte del Plan General de Contabilidad de Pymes (RD 1515/2007) y, para las cuentas que solo tiene el plan normal, modelo abreviado del RD 1514/2007.
 * Con «†» van las que el modelo no coloca: van donde dice su definición (docs/DECISIONES.md).
 */
export type Linea = { id: string; /** 0 son los grandes bloques. */ nivel: 0 | 1 | 2 | 3; /** Principio del código. Gana el más largo. */ cuentas?: string; /** Suma de otras líneas: no lleva cuentas propias. */ suma?: string[] }

const ACTIVO: Linea[] = [
  { id: 'activo', nivel: 0, suma: ['anc', 'ac'] },
  { id: 'anc', nivel: 1, suma: ['anc1', 'anc2', 'anc3', 'anc4', 'anc5', 'anc6'] },
  { id: 'anc1', nivel: 2, cuentas: '20 280 290' },
  { id: 'anc2', nivel: 2, cuentas: '21 281 291 23' },
  { id: 'anc3', nivel: 2, cuentas: '22 282 292' },
  { id: 'anc4', nivel: 2, cuentas: '2403 2404 2413 2414 2423 2424 2493 2494 2933 2934 2943 2944 2953 2954' },
  // † 24, 293, 294 y 295 sin su cuarta cifra
  { id: 'anc5', nivel: 2, cuentas: '24 25 26 293 294 295 296 297 298' },
  { id: 'anc6', nivel: 2, cuentas: '474' },
  { id: 'ac', nivel: 1, suma: ['ac0', 'ac1', 'ac2', 'ac3', 'ac4', 'ac5', 'ac6'] },
  { id: 'ac0', nivel: 2, cuentas: '580 581 582 583 584 599' },
  { id: 'ac1', nivel: 2, cuentas: '3 407' },
  { id: 'ac2', nivel: 2, suma: ['ac21', 'ac22', 'ac23'] },
  { id: 'ac21', nivel: 3, cuentas: '43 490 493' },
  // † 5585
  { id: 'ac22', nivel: 3, cuentas: '558' },
  { id: 'ac23', nivel: 3, cuentas: '44 460 470 471 472 473 544' },
  { id: 'ac3', nivel: 2, cuentas: '5303 5304 5313 5314 5323 5324 5333 5334 5343 5344 5353 5354 5393 5394 5523 5524 5933 5934 5943 5944 5953 5954' },
  // † 53, 552, 553, 554, 593, 594 y 595 sin más cifras
  { id: 'ac4', nivel: 2, cuentas: '53 540 541 542 543 545 546 547 548 549 551 552 553 554 5525 5590 5593 565 566 593 594 595 596 597 598' },
  { id: 'ac5', nivel: 2, cuentas: '480 567' },
  { id: 'ac6', nivel: 2, cuentas: '57' },
]

const PASIVO: Linea[] = [
  { id: 'pasivo', nivel: 0, suma: ['pn', 'pnc', 'pc'] },
  { id: 'pn', nivel: 1, suma: ['pn1', 'pn2', 'pn3'] },
  { id: 'pn1', nivel: 2, suma: ['pn11', 'pn12', 'pn13', 'pn14', 'pn15', 'pn16', 'pn17', 'pn18', 'pn19', 'pn1a'] },
  // † 550: se salda contra la 102 al cerrar
  { id: 'pn11', nivel: 3, cuentas: '100 101 102 550' },
  { id: 'pn12', nivel: 3, cuentas: '103 104' },
  { id: 'pn13', nivel: 3, cuentas: '110' },
  { id: 'pn14', nivel: 3, cuentas: '112 113 114 115 119' },
  { id: 'pn15', nivel: 3, cuentas: '108 109' },
  { id: 'pn16', nivel: 3, cuentas: '120 121' },
  { id: 'pn17', nivel: 3, cuentas: '118' },
  { id: 'pn18', nivel: 3, cuentas: '129' },
  { id: 'pn19', nivel: 3, cuentas: '557' },
  { id: 'pn1a', nivel: 3, cuentas: '111' },
  // † 1341, 135, 136 y los grupos 8 y 9, que acaban en el 13
  { id: 'pn2', nivel: 2, cuentas: '133 134 135 136 137 8 9' },
  { id: 'pn3', nivel: 2, cuentas: '130 131 132' },
  { id: 'pnc', nivel: 1, suma: ['pnc1', 'pnc2', 'pnc3', 'pnc4', 'pnc5'] },
  { id: 'pnc1', nivel: 2, cuentas: '14' },
  { id: 'pnc2', nivel: 2, suma: ['pnc21', 'pnc22', 'pnc23'] },
  { id: 'pnc21', nivel: 3, cuentas: '1605 170' },
  { id: 'pnc22', nivel: 3, cuentas: '1625 174' },
  // † 15 y 16 sin más cifras
  { id: 'pnc23', nivel: 3, cuentas: '15 16 171 172 173 175 176 177 178 179 180 185 189' },
  { id: 'pnc3', nivel: 2, cuentas: '1603 1604 1613 1614 1623 1624 1633 1634' },
  { id: 'pnc4', nivel: 2, cuentas: '479' },
  { id: 'pnc5', nivel: 2, cuentas: '181' },
  { id: 'pc', nivel: 1, suma: ['pc0', 'pc1', 'pc2', 'pc3', 'pc4', 'pc5'] },
  { id: 'pc0', nivel: 2, cuentas: '585 586 587 588 589' },
  { id: 'pc1', nivel: 2, cuentas: '499 529' },
  { id: 'pc2', nivel: 2, suma: ['pc21', 'pc22', 'pc23'] },
  { id: 'pc21', nivel: 3, cuentas: '5105 520 527' },
  { id: 'pc22', nivel: 3, cuentas: '5125 524' },
  // † 195, 197, 199, 502, 507, 51 y 556 sin más cifras
  { id: 'pc23', nivel: 3, cuentas: '1034 1044 19 50 51 521 522 523 525 526 528 551 552 553 554 5525 555 556 5595 5598 559 560 561 569' },
  { id: 'pc3', nivel: 2, cuentas: '5103 5104 5113 5114 5123 5124 5133 5134 5143 5144 5523 5524 5563 5564' },
  { id: 'pc4', nivel: 2, suma: ['pc41', 'pc42'] },
  { id: 'pc41', nivel: 3, cuentas: '400 401 403 404 405 406' },
  { id: 'pc42', nivel: 3, cuentas: '41 438 465 466 475 476 477' },
  { id: 'pc5', nivel: 2, cuentas: '485 568' },
]

const RESULTADO: Linea[] = [
  { id: 'r1', nivel: 2, cuentas: '70' },
  { id: 'r2', nivel: 2, cuentas: '6930 71 7930' },
  { id: 'r3', nivel: 2, cuentas: '73' },
  // † 693 y 793 sin su cuarta cifra
  { id: 'r4', nivel: 2, cuentas: '60 61 693 793' },
  { id: 'r5', nivel: 2, cuentas: '740 747 75' },
  { id: 'r6', nivel: 2, cuentas: '64 7950 7957' },
  { id: 'r7', nivel: 2, cuentas: '62 631 634 636 639 65 694 695 794 7954' },
  { id: 'r8', nivel: 2, cuentas: '68' },
  { id: 'r9', nivel: 2, cuentas: '746' },
  // † 795 sin su cuarta cifra
  { id: 'r10', nivel: 2, cuentas: '795' },
  { id: 'r11', nivel: 2, cuentas: '670 671 672 690 691 692 770 771 772 774 790 791 792' },
  // Gastos e ingresos excepcionales: lo añaden las normas de elaboración, norma 6.ª, punto 6
  { id: 'r11b', nivel: 2, cuentas: '678 778' },
  { id: 'explotacion', nivel: 1, suma: ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8', 'r9', 'r10', 'r11', 'r11b'] },
  { id: 'r12', nivel: 2, cuentas: '760 761 762 767 769' },
  { id: 'r13', nivel: 2, cuentas: '660 661 662 664 665 669' },
  { id: 'r14', nivel: 2, cuentas: '663 763' },
  { id: 'r15', nivel: 2, cuentas: '668 768' },
  { id: 'r16', nivel: 2, cuentas: '666 667 673 675 696 697 698 699 766 773 775 796 797 798 799' },
  { id: 'financiero', nivel: 1, suma: ['r12', 'r13', 'r14', 'r15', 'r16'] },
  { id: 'antes', nivel: 1, suma: ['explotacion', 'financiero'] },
  { id: 'r17', nivel: 2, cuentas: '630 633 638' },
  { id: 'resultado', nivel: 0, suma: ['antes', 'r17'] },
]
export const MODELOS = { activo: ACTIVO, pasivo: PASIVO, resultado: RESULTADO }
export const LINEA_RESULTADO = 'pn18', LINEA_ANTERIORES = 'pn16'

const indice = (lineas: Linea[]) => new Map(lineas.flatMap((l) => (l.cuentas?.split(' ') ?? []).map((c) => [c, l.id] as const)))
const DE = { activo: indice(ACTIVO), pasivo: indice(PASIVO), resultado: indice(RESULTADO) }
const buscar = (donde: Map<string, string>, cuenta: string) => {
  for (let n = Math.min(4, cuenta.length); n > 0; n--) { const id = donde.get(cuenta.slice(0, n)); if (id) return { id, n } }
  return null
}

/** Línea de una cuenta de balance. Las que pueden ser un derecho o una deuda, como la 551, van según su saldo (Debe menos Haber). */
export function lineaBalance(cuenta: string, saldo: bigint) {
  const a = buscar(DE.activo, cuenta), p = buscar(DE.pasivo, cuenta)
  if (a && p && a.n === p.n) return saldo >= 0n ? { lado: 'activo' as const, id: a.id } : { lado: 'pasivo' as const, id: p.id }
  if (a && (!p || a.n > p.n)) return { lado: 'activo' as const, id: a.id }
  return p && { lado: 'pasivo' as const, id: p.id }
}
export const lineaResultado = (cuenta: string) => buscar(DE.resultado, cuenta)?.id ?? null
