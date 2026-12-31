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

## Sin fuente oficial

- **Cálculo del carácter de control de las sociedades.** La Orden EHA/451/2008 dice que existe, pero no publica cómo se calcula. Se usa el método de uso general. Por eso, si no coincide, el programa avisa y deja continuar en vez de bloquear.
- **Plazo de Verifactu.** Según la prensa ([Autónomos y Emprendedor](https://www.autonomosyemprendedor.es)), el RDL 43/2026, convalidado el 22/12/2026, lo aplaza hasta el 6/10/2028. No se ha leído en el BOE. No afecta todavía: los registros se guardan, no se envía nada y la factura no lleva QR ni la frase «VERI*FACTU».
- **Registros de anulación y de eventos de Verifactu.** Sin comprobar. El de eventos es un formato propio del programa.

## Erratas del BOE en el cuadro de cuentas

El cuadro consolidado repite o cambia algunos nombres. Se han corregido con la quinta parte del mismo texto, que define cada cuenta:

- Pymes: 232, 233, 237 y 239 ponían «Propiedad industrial»; 606 ponía «Proveedores, otras partes vinculadas»; 664 ponía «Gastor».
- Normal: 500 y 501 estaban en la misma línea y faltaba la 502; faltaba la 1141; la 1623 ponía «empresas de grupo».
- En los dos: espacios que faltaban entre palabras y una tilde de más.

## Volver a comprobar

IVA y retenciones de 2027, antes de emitir facturas con fecha de 2027: los tipos guardados se consultaron para 2026.

Verifactu y factura electrónica, al empezar las fases 1, 2, 5 y 12 (apartado 8 de la especificación).
