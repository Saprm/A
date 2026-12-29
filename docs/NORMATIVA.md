# Normativa usada

| Dato | Dónde se usa | Fuente | Consultado |
|---|---|---|---|
| Letra del NIF: resto de dividir entre 23. En el NIE, X=0, Y=1, Z=2 | `modulos/nif` | [Ministerio del Interior](https://www.interior.gob.es/opencms/es/servicios-al-ciudadano/tramites-y-gestiones/dni/calculo-del-digito-de-control-del-nif-nie/) | 29/12/2026 |
| NIF de sociedades: letra (A anónimas, B limitadas), siete cifras y carácter de control | `modulos/nif` | [Orden EHA/451/2008, BOE](https://boe.es/buscar/pdf/2008/BOE-A-2008-3580-consolidado.pdf) | 29/12/2026 |

## Sin fuente oficial

- **Cálculo del carácter de control de las sociedades.** La Orden EHA/451/2008 dice que existe, pero no publica cómo se calcula. Se usa el método de uso general. Por eso, si no coincide, el programa avisa y deja continuar en vez de bloquear.

## Volver a comprobar

Verifactu y factura electrónica, al empezar las fases 1, 2, 5 y 12 (apartado 8 de la especificación).
