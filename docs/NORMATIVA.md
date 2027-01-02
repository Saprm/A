# Normativa usada

| Dato | Dónde se usa | Fuente | Consultado |
|---|---|---|---|
| Letra del NIF: resto de dividir entre 23. En el NIE, X=0, Y=1, Z=2 | `modulos/nif` | [Ministerio del Interior](https://www.interior.gob.es/opencms/es/servicios-al-ciudadano/tramites-y-gestiones/dni/calculo-del-digito-de-control-del-nif-nie/) | 29/12/2026 |
| NIF de sociedades: letra (A anónimas, B limitadas), siete cifras y carácter de control | `modulos/nif` | [Orden EHA/451/2008, BOE](https://boe.es/buscar/pdf/2008/BOE-A-2008-3580-consolidado.pdf) | 29/12/2026 |
| Tipos de IVA de 2026: 21 % (art. 90.Uno de la Ley 37/1992), 10 % (91.Uno), 4 % (91.Dos) y 0 % en donativos | tabla `tipos_impuesto` | [Agencia Tributaria](https://sede.agenciatributaria.gob.es/static_files/Sede/Tema/IVA/IVA_reperc/Tipos_IVA_2026_26_02_2026.pdf) | 31/12/2026 |
| Retenciones de IRPF de 2026: 15, 7, 1, 2 y 19 % | tabla `tipos_impuesto` | [Agencia Tributaria](https://sede.agenciatributaria.gob.es/static_files/Sede/Programas_ayuda/Retenciones/2026/CUADRO_TIPOS_RETENCION_IRPF_2026.pdf) | 31/12/2026 |
| Contenido obligatorio de la factura (art. 6 del RD 1619/2012) | `modulos/ventas` | [Agencia Tributaria, Manual de IVA 2026](https://sede.agenciatributaria.gob.es/Sede/ayuda/manuales-videos-folletos/manuales-practicos/manual-iva-2026/capitulo-10-obligac-formales-suj-registro/obligaciones-materia-facturacion/contenido-general-facturas-ordinarias.html) | 31/12/2026 |
| Datos del registro de alta y su huella (Orden HAC/1177/2024, art. 13). La huella coincide con el ejemplo publicado | `modulos/facturacion` | [Agencia Tributaria](https://sede.agenciatributaria.gob.es/Sede/iva/sistemas-informaticos-facturacion-verifactu/cuestiones-generales/contenido-registro-facturacion-alta_.html) | 31/12/2026 |
| Cuadro de cuentas de pymes (RD 1515/2007, cuarta parte) | `0004_plan_cuentas.sql` | [BOE, texto consolidado](https://www.boe.es/buscar/pdf/2007/BOE-A-2007-19966-consolidado.pdf) | 31/12/2026 |
| Cuadro de cuentas normal (RD 1514/2007, cuarta parte) | `0004_plan_cuentas.sql` | [BOE, texto consolidado](https://www.boe.es/buscar/pdf/2007/BOE-A-2007-19884-consolidado.pdf) | 31/12/2026 |
| Los descuentos concedidos antes o en el momento de la venta no entran en la base del IVA (art. 78.Tres.2.º de la Ley 37/1992) | `modulos/ventas/calculo.ts` | [BOE, texto consolidado](https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740) | 31/12/2026 |
| La cuenta 706 es para descuentos por pronto pago «no incluidos en factura»; la 709, para rappels (RD 1515/2007, quinta parte) | `modulos/contabilidad` | [BOE, texto consolidado](https://www.boe.es/buscar/pdf/2007/BOE-A-2007-19966-consolidado.pdf) | 31/12/2026 |
| Factura simplificada: hasta 400 € con IVA, o 3.000 € en las actividades del art. 4.2; casos en que no se permite (art. 4.4) y contenido (art. 7) | `modulos/ventas/faltas.ts` | RD 1619/2012, [BOE](https://www.boe.es/buscar/act.php?id=BOE-A-2012-14696) | 31/12/2026 |
| Series aparte para rectificativas (art. 6.1.a) y para simplificadas (art. 7.1.a) | `modulos/empresas`, `0007` | RD 1619/2012, [BOE](https://www.boe.es/buscar/act.php?id=BOE-A-2012-14696) | 31/12/2026 |
| Rectificativas: cuándo, identificación de la original, importes por diferencia y plazo de cuatro años (art. 15) | `modulos/ventas` | RD 1619/2012, [BOE](https://www.boe.es/buscar/act.php?id=BOE-A-2012-14696) | 31/12/2026 |
| Causas de modificación de la base: devoluciones, descuentos posteriores (art. 80) | `modulos/ventas` | Ley 37/1992, [BOE](https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740) | 31/12/2026 |
| Recargo de equivalencia: 5,2, 1,4 y 0,5 % (art. 161); solo productos y comerciantes minoristas que no sean sociedades (art. 156) | tabla `tipos_impuesto`, `modulos/contactos` | Ley 37/1992, [BOE](https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740) | 31/12/2026 |
| Exportación (art. 21), entregas a la UE (art. 25), servicios a empresas de fuera (art. 69) e inversión del sujeto pasivo (art. 84.Uno.2.º). Canarias, Ceuta y Melilla quedan fuera del IVA (art. 3) | tabla `tipos_impuesto`, `modulos/paises.ts` | Ley 37/1992, [BOE](https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740) | 31/12/2026 |
| Claves F1, F2, R1, R4 y R5, calificación de la operación y régimen | `modulos/facturacion` | Orden HAC/1177/2024, [BOE](https://www.boe.es/buscar/act.php?id=BOE-A-2024-22138) | 31/12/2026 |
| Cuentas 706, 708 y 709: qué se apunta en cada una (quinta parte) | `modulos/contabilidad` | [RD 1515/2007, BOE](https://www.boe.es/buscar/pdf/2007/BOE-A-2007-19966-consolidado.pdf) | 31/12/2026 |
| Una factura puede reunir entregas del mismo mes natural (art. 13), y a empresas se factura antes del día 16 del mes siguiente (art. 11 y 13). Fecha de la operación si es distinta (art. 6.1.i) | `modulos/previos` | RD 1619/2012, [BOE](https://www.boe.es/buscar/act.php?id=BOE-A-2012-14696) | 31/12/2026 |
| Portes dentro de la base imponible (art. 78.Dos.1.º). Suplidos fuera de ella: con mandato expreso y a nombre del cliente, hay que justificar su importe y no se deduce su IVA (art. 78.Tres.3.º) | `modulos/ventas/calculo.ts` | Ley 37/1992, [BOE](https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740) | 31/12/2026 |
| Cuenta 440, Deudores, para los suplidos. El Plan no nombra los suplidos: la eligió el usuario el 31/12/2026 | `modulos/contabilidad` | [RD 1515/2007, BOE](https://www.boe.es/buscar/pdf/2007/BOE-A-2007-19966-consolidado.pdf) | 31/12/2026 |
| Factura electrónica entre empresas: norma EN 16931 y sintaxis UBL (art. 7). Las simplificadas quedan fuera (art. 4) | `modulos/ventas/ubl.ts` | RD 238/2026, [BOE](https://www.boe.es/buscar/act.php?id=BOE-A-2026-7295) | 31/12/2026 |
| Mensaje de factura electrónica y sus listas de códigos (anexo I). Leído, **aún sin aplicar** | fase 12 | Orden HAC/1028/2026, [BOE](https://www.boe.es/buscar/act.php?id=BOE-A-2026-20587) | 31/12/2026 |
| Verifactu y factura electrónica: el RDL 43/2026 une la fecha de Verifactu a la de la factura electrónica de las empresas pequeñas, el 6 de octubre de 2028. Convalidado el 24/12/2026 en el BOE | fase 12 | [RDL 43/2026](https://www.boe.es/buscar/act.php?id=BOE-A-2026-24701), [convalidación](https://www.boe.es/buscar/act.php?id=BOE-A-2026-27040) | 31/12/2026 |
| IVA de vehículos: se presume la mitad en turismos y motos (art. 95.Tres.2.ª) y se extiende a su combustible, recambios y reparaciones (95.Cuatro) | `modulos/compras` | Ley 37/1992, [BOE](https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740) | 01/01/2027 |
| Para deducir hace falta la factura completa, y nunca más IVA del que figura en ella (art. 97). Cuotas que no se deducen (art. 96) | `modulos/compras/servicio.ts` | Ley 37/1992, [BOE](https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740) | 01/01/2027 |
| Un ticket solo sirve para deducir si lleva el NIF y el domicilio de quien compra y la cuota separada (art. 7.2) | aviso del ticket | RD 1619/2012, [BOE](https://www.boe.es/buscar/act.php?id=BOE-A-2012-14696) | 01/01/2027 |
| Compras a la Unión Europea (arts. 13 y 71) e inversión del sujeto pasivo (art. 84.Uno.2.º): el IVA lo declara quien compra | `modulos/compras`, `modulos/contabilidad` | Ley 37/1992, [BOE](https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740) | 01/01/2027 |
| Cuentas 400, 410, 472, 477, 4751, 523 y 173: qué se apunta en cada una (quinta parte) | `modulos/contabilidad/calculo.ts` | [RD 1515/2007, BOE](https://www.boe.es/buscar/pdf/2007/BOE-A-2007-19966-consolidado.pdf) | 01/01/2027 |
| Lectura de Facturae 3.2, 3.2.1 y 3.2.2: nombres de los campos y su orden | `modulos/escaner/xml.ts` | [Estructura del formato, facturae.gob.es](https://www.facturae.gob.es/content/dam/facturae/formato/versiones/Esquema_castellano_v3_2_x_06_06_2017_unificado.pdf); versiones publicadas en [BOE-A-2014-3330](https://www.boe.es/buscar/doc.php?id=BOE-A-2014-3330) y [BOE-A-2017-9982](https://www.boe.es/buscar/doc.php?id=BOE-A-2017-9982) | 01/01/2027 |
| Dietas y kilometraje que no tributan: 53,34 € y 91,35 € al día si se duerme fuera (España y extranjero), 26,67 € y 48,08 € si no. Día, lugar y motivo. Solo en un municipio distinto del trabajo habitual y del domicilio | `modulos/compras/dietas.ts` | [Artículo 9 del RD 439/2007, BOE](https://www.boe.es/buscar/act.php?id=BOE-A-2007-6820) | 02/01/2027 |
| 0,26 € por kilómetro, más peaje y aparcamiento justificados, desde el 17/07/2023 | `modulos/compras/dietas.ts` | [Orden HFP/792/2023, BOE](https://www.boe.es/diario_boe/txt.php?id=BOE-A-2023-16461) | 02/01/2027 |
| Cuentas 465, 550, 551 y 629: qué se apunta en cada una (quinta parte). La 465 habla de las remuneraciones del personal; usarla para lo que adelanta un empleado lo eligió el usuario | `modulos/contabilidad/calculo.ts` | [RD 1515/2007, BOE](https://www.boe.es/buscar/pdf/2007/BOE-A-2007-19966-consolidado.pdf) | 02/01/2027 |
| Modelos de balance y de pérdidas y ganancias de pymes, y qué cuentas van en cada línea (RD 1515/2007, tercera parte). Los gastos e ingresos excepcionales van en «Otros resultados» (norma 6.ª, punto 6) | `modulos/contabilidad/modelos.ts` | [BOE, texto consolidado](https://www.boe.es/buscar/pdf/2007/BOE-A-2007-19966-consolidado.pdf) | 02/01/2027 |
| Modelos abreviados, para las cuentas que el de pymes no nombra (RD 1514/2007, tercera parte) | `modulos/contabilidad/modelos.ts` | [BOE, texto consolidado](https://www.boe.es/buscar/pdf/2007/BOE-A-2007-19884-consolidado.pdf) | 02/01/2027 |
| Qué es cada cuenta: 5200 préstamos y 5201 crédito dispuesto. Las tarjetas no se nombran: llevarlas a la 5201 es una interpretación (quinta parte) | `modulos/compras/tarjetas.ts`, `significados.ts` | [BOE, texto consolidado](https://www.boe.es/buscar/pdf/2007/BOE-A-2007-19966-consolidado.pdf) | 02/01/2027 |
| Porcentaje máximo y años máximos de amortización de cada clase de bien (art. 12.1.a). Intangibles: la veinteava parte como máximo (art. 12.2) | `modulos/activos/tipos.ts` | [Ley 27/2014, BOE](https://www.boe.es/buscar/act.php?id=BOE-A-2014-12328) | 02/01/2027 |
| Tabla de amortización simplificada para autónomos en estimación directa simplificada | `modulos/activos/tipos.ts` | [Orden de 27 de marzo de 1998, BOE](https://www.boe.es/buscar/act.php?id=BOE-A-1998-7200) | 02/01/2027 |
| Amortización según la vida útil y el valor residual, y cambios de estimación hacia delante (pymes, normas de inmovilizado material y de cambios de criterio) | `modulos/activos` | [RD 1515/2007, BOE](https://www.boe.es/buscar/pdf/2007/BOE-A-2007-19966-consolidado.pdf) | 02/01/2027 |
| Cuentas 280, 281, 282, 670, 671, 672, 680, 681, 682, 770, 771 y 772 (quinta parte) | `modulos/activos/calculo.ts` | [RD 1515/2007, BOE](https://www.boe.es/buscar/pdf/2007/BOE-A-2007-19966-consolidado.pdf) | 02/01/2027 |
| Cuentas 170, 520, 626 y 662, y gastos de la operación a resultados (pymes, norma de pasivos financieros, 2.1.1) | `modulos/prestamos` | [RD 1515/2007, BOE](https://www.boe.es/buscar/pdf/2007/BOE-A-2007-19966-consolidado.pdf) | 02/01/2027 |
| Impuesto de sociedades: tipos general, de microempresas por tramos, de reducida dimensión y de nueva creación, año a año (arts. 29.1 y 101 y disposición transitoria 44.ª), y límite del 70 % o un millón al compensar pérdidas (art. 26) | `modulos/contabilidad/cierre-calculo.ts` | [Ley 27/2014, BOE](https://www.boe.es/buscar/act.php?id=BOE-A-2014-12328) | 02/01/2027 |
| Cuentas anuales: plazo de tres meses, firma, balance abreviado, aplicación del resultado, reserva legal del 10 % hasta el 20 % del capital (arts. 253, 257, 258, 272, 273, 274 y 279) | `modulos/contabilidad/memoria.ts` | [Ley de Sociedades de Capital, BOE](https://www.boe.es/buscar/act.php?id=BOE-A-2010-10544) | 02/01/2027 |
| Libros obligatorios, conservación e inventario (arts. 25, 28 y 30) | `modulos/contabilidad/cierre.ts` | [Código de Comercio, BOE](https://www.boe.es/buscar/act.php?id=BOE-A-1885-6627) | 02/01/2027 |
| Cuentas 102, 120, 121, 129, 473, 4700, 4709, 4750, 4752, 550, 610 a 612 y 6300, y los diez apartados de la memoria de pymes | `cierre-calculo.ts`, `memoria.ts` | [RD 1515/2007, BOE](https://www.boe.es/buscar/pdf/2007/BOE-A-2007-19966-consolidado.pdf) | 02/01/2027 |
| Todas las sociedades mercantiles ponen en la memoria su periodo medio de pago a proveedores (disposición adicional 3.ª) | `modulos/contabilidad/cuentas-anuales.ts` | [Ley 15/2010, BOE](https://www.boe.es/buscar/act.php?id=BOE-A-2010-10708) | 02/01/2027 |
| Cómo se calcula ese periodo en una pyme y cómo se presenta (arts. 5.5 y 6.3) | `modulos/contabilidad/cuentas-anuales.ts` | [Resolución del ICAC de 29/01/2016, BOE](https://www.boe.es/buscar/doc.php?id=BOE-A-2016-1112) | 02/01/2027 |
| Qué llevan los libros de ingresos, gastos, bienes de inversión y provisiones y suplidos, y sus totales por trimestre y año (arts. 2, 3, 4, 6 y 9.1) | `modulos/libros` | [Orden HAC/773/2019, BOE](https://www.boe.es/buscar/act.php?id=BOE-A-2019-10487) | 02/01/2027 |
| Conceptos de ingreso y gasto de la actividad: los del modelo 100 de 2025, apartado D1 | `modulos/libros/calculo.ts` | [Orden HAC/277/2026, BOE](https://www.boe.es/buscar/act.php?id=BOE-A-2026-7041) | 02/01/2027 |

## Sin fuente oficial

- **Cálculo del carácter de control de las sociedades.** La Orden EHA/451/2008 dice que existe, pero no publica cómo se calcula. Se usa el método de uso general. Por eso, si no coincide, el programa avisa y deja continuar en vez de bloquear.
- **Reglas para los productores de programas.** El RD 238/2026 les da nueve meses desde la entrada en vigor de la Orden, hacia julio de 2027. Hay que volver a leerlo en la fase 12. No afecta todavía: los registros se guardan, no se envía nada y la factura no lleva QR ni la frase «VERI*FACTU».
- **Reglas de validación españolas de la factura electrónica.** Las especificaciones técnicas de la Agencia Tributaria no se han podido abrir. El archivo cumple la norma europea, no se ha comprobado con la española.
- **VIES.** Se usa el servicio de la Comisión Europea (`ec.europa.eu/taxation_customs/vies`). El formato de su respuesta se ha visto en un paquete de uso general, no en su documentación, y desde aquí no se ha podido preguntar de verdad. Probado solo con respuestas inventadas.
- **Registros de anulación y de eventos de Verifactu.** Sin comprobar. El de eventos es un formato propio del programa.

- **Ticket con los datos del cliente en Verifactu.** El registro lo guarda como F2 con destinatario. Falta comprobar en las validaciones de la Agencia Tributaria si pide otra forma. No se envía nada hasta la fase 12.

- **Suplidos en Verifactu.** Ahora quedan fuera del importe total del registro. Falta comprobarlo en la documentación de la Agencia Tributaria. No se envía nada hasta la fase 12.

- **Códigos de impuesto de Facturae.** No se ha podido abrir la tabla oficial que dice qué es cada código. El lector no depende de ella: mira el porcentaje, la base y la cuota, y comprueba que suman el total. Lo que no reconoce lo marca.

- **Retenciones de un autónomo al cerrar el año (473) y cuenta de su cuota de autónomos.** No se ha encontrado una regla oficial. La 473 no se toca y la cuota va a una subcuenta de la 642. El concepto del libro sí es el oficial.

## Erratas del BOE en el cuadro de cuentas

El cuadro consolidado repite o cambia algunos nombres. Se han corregido con la quinta parte del mismo texto, que define cada cuenta:

- Pymes: 232, 233, 237 y 239 ponían «Propiedad industrial»; 606 ponía «Proveedores, otras partes vinculadas»; 664 ponía «Gastor».
- Normal: 500 y 501 estaban en la misma línea y faltaba la 502; faltaba la 1141; la 1623 ponía «empresas de grupo».
- En los dos: espacios que faltaban entre palabras y una tilde de más.

## Volver a comprobar

La tabla simplificada de amortización de autónomos es de 1998 y seguía vigente al consultarla. Mírala otra vez antes de preparar una declaración de la renta (fase 5). Para cada clase de bien se ha elegido la línea más parecida de la tabla: un bien poco corriente puede tener otra.

Los límites de dietas y kilometraje, cada año: el programa usa los mismos para cualquier fecha. Tampoco comprueba los nueve meses seguidos en un mismo sitio, a partir de los cuales las dietas tributan.

IVA y retenciones de 2027, antes de emitir facturas con fecha de 2027: los tipos guardados se consultaron para 2026.

Verifactu y factura electrónica, al empezar las fases 1, 2, 5 y 12 (apartado 8 de la especificación).

Tipos del impuesto de sociedades y conceptos de los libros, cada año: los conceptos son los del modelo de la renta de 2025, y el de 2026 se publicará en primavera de 2027.
