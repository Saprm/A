# Especificación: programa de gestión y contabilidad de empresa

Versión 1.0 · 28 de diciembre de 2026
Para: Claude Code. Autor de las decisiones: el usuario, mediante encuesta.

Marcas usadas en este documento:

- Sin marca: lo decidió el usuario. No se cambia sin preguntarle.
- **[Propuesta]**: hueco que el usuario no concretó y que se ha rellenado con un criterio prudente. Se aplica tal cual, y el usuario puede cambiarlo.
- **[Verificar]**: dato legal o técnico que hay que comprobar en la fuente oficial antes de programarlo.

---

## 1. Instrucciones para Claude Code

Lee el documento entero antes de escribir código.

### 1.1 Con quién trabajas

El usuario no sabe programar. Por tanto:

1. Instala y configura tú todo lo que puedas. Si algo debe hacerlo él, da un solo paso cada vez: qué abrir, qué pulsar, qué escribir y qué debe ver al terminar.
2. Habla en español y sin jerga. Si un término técnico es inevitable, explícalo en una frase.
3. No le pidas que lea código ni que elija entre opciones técnicas. Elige tú y apúntalo.
4. Cuando algo falle, di qué ha pasado, si se ha perdido algún dato y qué vas a hacer.

### 1.2 Cuándo preguntar

Pregunta y espera respuesta solo si la duda afecta a **dinero, impuestos o datos** (importes, asientos, modelos fiscales, borrados, privacidad). En todo lo demás elige la opción más prudente, apúntala en `docs/DECISIONES.md` y sigue.

Las preguntas llevan 2 a 4 opciones, una recomendada y un ejemplo con cifras.

### 1.3 Cómo se trabaja

1. Por fases, en el orden del apartado 14. **No empieces una fase sin que el usuario haya probado y aprobado la anterior.**
2. Al empezar una fase: explica en pocas líneas qué podrá hacer el usuario al terminar.
3. Al terminar una fase: ejecuta todas las pruebas, pásale una lista de comprobaciones de 5 a 10 pasos y espera su visto bueno.
4. Guarda el trabajo con Git al acabar cada parte que funcione.
5. Haz una copia de la base de datos antes de cualquier cambio en su estructura.
6. No dejes botones que no hacen nada. Lo que pertenezca a una fase futura no se muestra.
7. No inventes normas, tipos impositivos, cuentas ni formatos oficiales. Compruébalos en la fuente oficial (AEAT, BOE, ICAC, Seguridad Social) y anota enlace y fecha en `docs/NORMATIVA.md`. Si no puedes comprobarlo, dilo y pregunta.
8. No digas que algo funciona sin haberlo ejecutado.

### 1.4 Archivos que debes mantener

| Archivo | Contenido |
|---|---|
| `CLAUDE.md` | Resumen de estas reglas, comandos del proyecto y fase actual. Corto. |
| `docs/ESPECIFICACION.md` | Este documento |
| `docs/PROGRESO.md` | Fases y tareas hechas, en curso y pendientes |
| `docs/DECISIONES.md` | Fecha, decisión, motivo y si es reversible |
| `docs/NORMATIVA.md` | Cada dato legal usado, con enlace y fecha de consulta |
| `docs/MANUAL.md` | Manual de uso para el usuario, ampliado en cada fase |

---

## 2. Qué se construye

Un programa web para **registrar todo lo de una empresa y llevar su contabilidad**, con la organización de Holded como referencia.

| Tema | Decisión |
|---|---|
| Objetivo | Llevar una empresa real, propia o de alguien cercano. Quizá venderlo más adelante. |
| Situación hoy | No hay ninguna empresa concreta. Se construye y prueba con una empresa de ejemplo. |
| Usuarios | Sobre todo una persona. Alguna más de forma ocasional. |
| Empresas | Varias, cambiando de una a otra desde el menú |
| Tipo | Sociedad (SL, SA) o autónomo; se elige al crear cada empresa |
| Territorio | Península y Baleares (IVA). Nada de IGIC, IPSI ni TicketBAI. |
| Sectores | De todo: servicios, comercio, distribución, fabricación |
| Volumen | De 50 a 500 facturas y gastos al mes por empresa |
| Moneda | Solo euros |
| Idioma | Español, con los textos separados para poder traducir |
| Fecha límite | Ninguna. Prima la calidad. |
| Funciona sin internet | No es necesario que el móvil o el navegador trabajen desconectados |

**Lo que debe funcionar antes que nada:** crear una factura, cobrarla y ver su asiento. Es el final de la fase 1.

### 2.1 Nombre

Sin decidir. **[Propuesta]** Nombre provisional: **Cuadra**. Debe estar en un único archivo de configuración (nombre, logo, color) para cambiarlo en un minuto. Otras ideas: Asiento, Libro Claro, Haberia. No se ha comprobado si están registrados; hay que mirarlo antes de vender.

### 2.2 Relación con Holded

Se toma como referencia **la organización en apartados y los flujos**. No se copian su marca, logo, iconos, textos ni diseño visual exacto.

---

## 3. Conflictos detectados y cómo se resuelven

Estas respuestas chocaban entre sí. Quedan resueltas así:

| Conflicto | Resolución |
|---|---|
| Presupuesto de 0 € y uso de Claude como IA | Claude se conecta al programa mediante un **servidor MCP local**, con la cuenta de Claude del usuario y sin pagar API. La IA dentro del programa se construye con proveedor intercambiable y tope mensual, y **nace apagada** hasta que se ponga una clave. Todo lo esencial funciona sin IA. |
| Presupuesto de 0 € y programa accesible desde internet | Su PC se conecta con un túnel gratuito. Único coste previsible: **un dominio propio, unos 10 a 15 € al año**. Se avisa antes de llegar a esa fase. |
| Datos en su PC y cliente que firma, paga o consulta por enlace | Todo lo que necesita internet va junto en la fase 11. Hasta entonces no aparece en pantalla. |
| Nóminas calculadas de verdad | Primero se registra el resumen de la asesoría y se genera el asiento. El cálculo propio es la **última fase**. |
| Casi todo en la primera versión | Todo se construye, por fases. La primera versión completa es el final de la fase 13. |
| «Muestra las casillas» y «también genera el fichero» | Las dos cosas |
| Operaciones con la UE activadas, pero modelo 349 sin marcar | **[Propuesta]** Se añade el **349**, porque es la declaración de esas operaciones |
| Asientos editables con el mes abierto, y facturas emitidas intocables | En un asiento nacido de una factura emitida se puede cambiar la cuenta de ingreso o las etiquetas, nunca importes, impuestos, fecha ni cliente. Un asiento manual se edita entero. Siempre con historial. |
| MCP desde el principio y API «más adelante» | El MCP usa los mismos servicios internos que la web. No se publica API para terceros, pero la lógica queda separada de las pantallas para poder hacerlo. |
| «Sociedad y autónomo» con el mismo programa | La contabilidad tiene dos modos (apartado 7.1) |

---

## 4. Tecnología

### 4.1 Piezas

Usar la versión estable más reciente de cada una en el momento de empezar, y fijarla.

| Pieza | Elección |
|---|---|
| Aplicación | Next.js (App Router) y TypeScript en modo estricto |
| Base de datos | PostgreSQL instalado como servicio de Windows |
| Acceso a datos | Drizzle ORM con migraciones SQL **[Propuesta]** |
| Usuarios | Better Auth, con roles y segundo paso TOTP **[Propuesta]** |
| Interfaz | Tailwind CSS y shadcn/ui, con tema propio **[Propuesta]** |
| Validación | Zod, compartida entre formulario y servidor |
| Decimales | `decimal.js`. Prohibido usar `number` para dinero. |
| PDF | Plantilla HTML convertida con Playwright (Chromium) |
| Lectura de tickets | Texto del propio PDF si lo tiene; si no, Tesseract en español |
| Tareas programadas | pg-boss, sobre la misma base de datos |
| Archivos | Carpeta local fuera del proyecto, con acceso siempre a través del programa |
| Pruebas | Vitest para cálculos y Playwright para recorridos completos |

### 4.2 Funcionamiento en el PC

- El programa arranca solo con Windows y se abre en `http://localhost:3000`.
- Se puede instalar como app desde el navegador (PWA), con icono propio.
- Un acceso directo para abrirlo y otro para ver si está en marcha.
- Actualizar: un único comando que hace copia, actualiza, migra, prueba y, si falla, vuelve atrás.

### 4.3 Organización del código

```
src/
  app/            pantallas y rutas
  modulos/        ventas, compras, contabilidad, impuestos, bancos, almacen...
    <modulo>/
      servicio.ts    reglas de negocio, única vía para cambiar datos
      calculo.ts     cálculos puros, sin base de datos, con pruebas
      esquema.ts     validaciones
  db/             tablas, migraciones y datos de ejemplo
  mcp/            servidor MCP, llama a los servicios
  textos/es.json  todos los textos de la interfaz
  config/marca.ts nombre, logo y color
docs/
```

Web, tareas programadas, IA y MCP pasan por los mismos servicios y los mismos permisos. Ninguno escribe directamente en la base de datos.

### 4.4 Preparado para la nube y para vender

- Configuración por variables de entorno. Ninguna ruta de Windows escrita en el código.
- Archivos detrás de una interfaz que permita cambiar carpeta local por almacenamiento en la nube.
- Todas las tablas de negocio llevan `empresa_id`.

---

## 5. Reglas que se cumplen siempre

### 5.1 Dinero y redondeo

1. Importes finales: enteros en céntimos (`bigint`). Precios unitarios y cantidades: `numeric` con hasta 6 decimales.
2. Redondeo a 2 decimales, mitad hacia fuera del cero.
3. Importe de línea = cantidad × precio, menos descuento de línea, redondeado.
4. El descuento global se reparte entre los tipos de IVA en proporción a su base. El céntimo sobrante va a la base mayor.
5. La cuota de IVA se calcula **sobre la suma de bases de cada tipo**, no línea a línea.
6. Con precios que incluyen IVA, se obtiene la base por grupo y la cuota es la diferencia, de modo que el total coincida con lo mostrado.

Prueba obligatoria:

| Línea | Cálculo | Base |
|---|---|---|
| A, IVA 21 % | 3 × 19,99 € con 10 % de descuento | 53,97 € |
| B, IVA 10 % | 2 × 4,55 € | 9,10 € |

Cuotas: 11,33 € y 0,91 €. **Total: 75,31 €.**

### 5.2 Contabilidad

1. Un asiento se guarda solo si Debe = Haber. Lo garantiza también la base de datos.
2. Documento, vencimientos, asiento y existencias se guardan en una misma transacción: o todo o nada.
3. Un documento contabilizado no se borra.
4. En un mes bloqueado no se crea, edita ni anula nada. Reabrirlo exige ser administrador y escribir un motivo.
5. Cada asiento automático enlaza con su documento, y el documento con su asiento.
6. Los saldos se calculan a partir de los apuntes. Si se guardan resúmenes por velocidad, una prueba comprueba que coinciden.

### 5.3 Facturas emitidas

1. En borrador no tiene número definitivo. El número se asigna al emitir, sin huecos ni repetidos, aunque dos personas emitan a la vez.
2. La fecha no puede ser anterior a la de la última emitida de esa serie. Si ocurre, se bloquea y se explica.
3. Emitida, **no se modifica**: se corrige con una rectificativa.
4. Al emitir se guarda copia fija de los datos fiscales de emisor y cliente, y el PDF generado.

### 5.4 Separación entre empresas

Ningún dato de una empresa puede verse desde otra. Se aplica en los servicios y además con seguridad por filas en PostgreSQL. Hay pruebas que intentan saltárselo.

### 5.5 Historial y borrado

- Se registra quién, cuándo, qué cambió, valor anterior y nuevo, y origen (web, móvil, tarea, IA, MCP). El historial no se puede editar.
- Borrar lleva a una papelera de la que se puede recuperar. **[Propuesta]** Se vacía solo a mano.
- Lo contabilizado no se borra: se anula o rectifica.

### 5.6 Impuestos y tablas que cambian

Tipos de IVA, recargo, retenciones, cotizaciones y casillas de modelos se guardan en tablas **con fecha de inicio y fin**, nunca dentro del código. Un documento usa los vigentes en su fecha.

---

## 6. Módulos y pantallas

### 6.1 Menú

Barra lateral plegable, con iconos y nombres. Arriba: selector de empresa, buscador (Ctrl+K), botón **Nuevo**, avisos y usuario.

```
Inicio
Ventas          Facturas · Presupuestos · Pedidos · Albaranes · Recurrentes y contratos
Compras         Gastos · Escáner · Pedidos a proveedores · Gastos recurrentes
Contactos
CRM             Embudo · Tareas
Productos       Catálogo · Almacenes · Movimientos · Tarifas
Fabricación     Escandallos · Órdenes
Bancos          Cuentas · Conciliación · Previsión · Remesas · Caja
Contabilidad    Asientos · Mayor · Balances · Activos · Préstamos · Cierre · Plan de cuentas
Impuestos       Calendario · Modelos · Libros de IVA
Proyectos
Equipo          Empleados · Fichaje · Ausencias · Nóminas
Documentos
Informes
Asistente
Ajustes
```

En **Ajustes** se pueden ocultar módulos por empresa. Un autónomo de servicios no debería ver Fabricación ni Almacenes.

### 6.2 Comportamiento común

- **Listados:** buscar, filtrar, ordenar, elegir columnas, guardar filtros, seleccionar varios y exportar a Excel, CSV y PDF. Paginación en servidor.
- **Fichas:** datos a la izquierda; estado, importes y acciones a la derecha; pestañas de documentos relacionados, adjuntos, notas e historial.
- **Formularios:** guardan el borrador solos, muestran el error junto al campo y permiten usar solo teclado.
- **Vacíos:** cada pantalla sin datos explica para qué sirve y ofrece crear el primero.
- **Ayuda:** botón en cada pantalla con una explicación breve y un ejemplo.
- **Nuevo:** accesible en todas las pantallas; ofrece factura, presupuesto, gasto, contacto, producto, asiento y tarea.
- **Buscador:** encuentra documentos por número, contactos por nombre o NIF, productos, cuentas, pantallas y acciones.

### 6.3 Inicio

Tarjetas que el usuario puede ordenar y ocultar: facturado y cobrado del mes con comparación, saldo en bancos, próximos cobros y pagos, facturas vencidas, tareas de hoy, próximos impuestos, gastos por confirmar, movimientos por conciliar, documentos que caducan y stock bajo.

### 6.4 Contactos

- Un contacto puede ser **cliente y proveedor a la vez**.
- Datos: nombre fiscal y comercial, NIF o NIF-IVA, tipo (empresa, autónomo, particular), varias personas, varias direcciones, forma de pago, vencimiento, IBAN, tarifa, retención habitual, recargo de equivalencia, etiquetas, adjuntos, notas y campos inventados por el usuario.
- Validación del NIF, NIE y CIF por su dígito de control. Para clientes de la UE, comprobación en VIES guardando fecha y resultado.
- Aviso si ya existe otro contacto con el mismo NIF.
- La ficha muestra saldo por cobrar y por pagar, documentos y actividad.

### 6.5 Ventas

**Documentos:** presupuesto, proforma, pedido, albarán, factura, factura simplificada, rectificativa y factura recurrente.

**Conversión:** presupuesto → pedido → albarán → factura. Se puede saltar pasos, servir en parte y juntar varios albaranes en una factura. Todo queda enlazado.

| Documento | Estados |
|---|---|
| Presupuesto | Borrador, enviado, visto, aceptado, rechazado, caducado, facturado |
| Pedido | Borrador, confirmado, servido en parte, servido, cancelado |
| Albarán | Borrador, entregado, facturado |
| Factura | Borrador, emitida, y luego cobrada en parte, cobrada, vencida o rectificada |

**Series:** una por defecto y año (`F26-0001`) y las que cree el usuario. Las rectificativas y las simplificadas usan series separadas. **[Propuesta]** El contador vuelve a 1 cada año.

**Impuestos:** IVA 21, 10, 4 y 0 %; exentas con su causa; retención de IRPF; recargo de equivalencia; entregas y servicios a la UE; exportaciones; inversión del sujeto pasivo. El motivo legal aparece escrito en la factura. No se incluye criterio de caja.

**Precio:** descuento por línea, global y por pronto pago; tarifas por cliente; portes; suplidos (fuera de la base imponible); precios con IVA incluido.

**Envío:** descargar PDF; email con la cuenta del propio usuario (SMTP); WhatsApp abriendo un mensaje ya escrito, sin servicio de pago; enlace con aviso de visto (fase 11).

**Cobros:** a mano, total o parcial; varios vencimientos; al conciliar; remesas SEPA; tarjeta con Stripe (fase 11, con comisión por operación y sin cuota fija **[Verificar]**).

**Impagos:** el programa avisa y propone el texto. **El usuario decide si se envía.** Nunca sale solo.

**Contratos y cuotas:** cliente, líneas, periodicidad, inicio, fin, aviso de renovación y subida de precio. Generan un **borrador** en su fecha, que el usuario emite. **[Propuesta]**

**PDF:** una plantilla limpia con logo y color. Contiene todos los datos obligatorios de factura **[Verificar RD 1619/2012]**, desglose por tipo de IVA, vencimientos, IBAN y espacio reservado para el QR de Verifactu.

### 6.6 Gastos y escáner

- Entrada a mano, arrastrando varios PDF o fotos, o con foto desde el móvil.
- El lector propone proveedor, NIF, número, fecha, bases, cuotas, total y cuenta. Marca lo dudoso.
- **Siempre queda en borrador hasta que el usuario confirma.** No hay aprobación por otras personas.
- Pantalla con el documento a un lado y los datos al otro.
- Comprobar que bases + cuotas − retención = total. Si no cuadra, no deja confirmar.
- El programa aprende la cuenta habitual de cada proveedor.
- Aviso de duplicado por: mismo archivo, mismo proveedor y número, o mismo proveedor, fecha e importe.
- También: gastos recurrentes, dietas y kilometraje, gastos pagados por un empleado, IVA no deducible total o parcial, y reparto entre varias cuentas y etiquetas.
- Un ticket sin los datos fiscales de la empresa avisa de que su IVA puede no ser deducible.

### 6.7 Productos, almacenes y compras

- Tipos: producto, servicio, cuota y pack.
- Variantes (talla, color), lotes con caducidad, números de serie, código de barras, fotos, precio de compra, margen, stock mínimo y tarifas.
- **Varios almacenes**, con traspasos, recuentos y ajustes con motivo.
- Se muestran existencias reales, reservadas y disponibles.
- Descuenta el **albarán**; si no hay albarán, la factura. Nunca los dos.
- **Se puede vender sin existencias, con aviso.** Al llegar la mercancía se regulariza el coste.
- Valoración por **precio medio ponderado**, por producto y empresa. Prueba: 10 uds. a 5,00 € y 5 uds. a 8,00 € dan 6,00 €.
- Los lotes que caducan antes se proponen primero.
- Pedidos a proveedores: borrador, enviado, recibido en parte, recibido y cancelado. Al llegar la factura se compara con lo pedido y recibido, y se señalan diferencias.

### 6.8 Fabricación

- Escandallo: componentes, cantidades, merma y mano de obra, con versiones.
- Orden: borrador, planificada, en curso, terminada, cancelada. Al terminar, resta componentes y suma producto acabado con su coste.
- Avisa si faltan componentes y propone el pedido de compra.
- Sin planificación avanzada de máquinas ni turnos.

### 6.9 Bancos y tesorería

- Cuentas bancarias, caja en efectivo con arqueo, tarjetas y traspasos.
- Importación de Norma 43, Excel y CSV. En Excel y CSV el usuario indica qué es cada columna una vez y se recuerda por banco.
- Reimportar el mismo fichero no duplica movimientos.
- **Conciliación automática solo si** el importe coincide al céntimo, hay un único candidato y además coincide el número de factura, NIF o IBAN. El resto se propone con porcentaje y motivo.
- Un movimiento puede cuadrar varias facturas y al revés. Todo se puede deshacer.
- Reglas creadas por el usuario y reglas sugeridas a partir de lo que confirma; las sugeridas no se activan sin su permiso.
- Previsión de caja a 3 meses con vencimientos, recurrentes, impuestos, nóminas y préstamos, más aviso de saldo bajo.
- Remesas SEPA de cobro y de pago en XML. El cobro exige identificador de acreedor dado por el banco y mandato firmado por el cliente **[Verificar formato vigente]**.
- Conexión automática con el banco: más adelante. Dejar preparado el punto de entrada.

### 6.10 Equipo

- Ficha, contrato, documentos y coste.
- Fichaje desde ordenador y móvil con entrada, pausa y salida. Las correcciones guardan el valor original, quién lo cambió y por qué. Registro diario conservado al menos cuatro años y exportable.
- Vacaciones y ausencias con solicitud, aprobación, saldo y calendario de quién está fuera.
- Nóminas: apartado 7.7.
- Los datos de salud no se piden: una baja se registra como ausencia, sin motivo médico.
- El registro horario digital obligatorio seguía sin aprobarse el 21 de diciembre de 2026. **[Verificar]** al construir esta parte.

### 6.11 Proyectos

- Cliente, fechas, presupuesto, responsables, tareas, horas, gastos y documentos.
- Tareas en tablero, lista y calendario.
- Horas con cronómetro y a mano.
- Facturación por horas, por hitos o a precio cerrado. Una hora facturada no se factura dos veces.
- Rentabilidad = ingresos − gastos imputados − horas × coste por hora.

### 6.12 CRM

- Un embudo con etapas que el usuario cambia. Inicial: lead, cualificado, propuesta, negociación, ganado y perdido.
- Oportunidad: contacto, importe, probabilidad, fecha prevista, tareas y actividad.
- Tareas y recordatorios de llamada, motivo de pérdida y botón para crear presupuesto.
- Emails: enviar desde la ficha y ver la conversación, conectando el buzón del usuario por IMAP. Solo se guardan correos de contactos existentes.
- Formulario web que crea contactos (fase 11), con protección contra abusos y texto de privacidad.

### 6.13 Documentos

Archivo con carpetas, etiquetas, empresa, contacto relacionado, fecha de caducidad y aviso previo. Sirve para escrituras, contratos, seguros y certificados. Busca también dentro del texto del PDF.

### 6.14 Informes

- Pérdidas y ganancias, EBITDA, desglose de gastos y evolución.
- Comparación con el mes y el año anteriores.
- Ventas por cliente y por producto, con margen.
- Clientes que más deben, con antigüedad de la deuda.
- Ratios: liquidez, tesorería, endeudamiento, margen bruto, margen EBITDA y fondo de maniobra. Cada uno con su fórmula y qué significa.
- Resultado por etiquetas.
- Pulsar en cualquier cifra abre los apuntes que la forman.

### 6.15 Portales (fase 11)

- **Cliente:** enlace privado con sus presupuestos, facturas y pagos. Puede firmar y pagar.
- **Firma de presupuestos:** código enviado al email, nombre, NIF, firma dibujada y aceptación. Se guarda como prueba el PDF, su huella, fecha y hora, dirección IP y correo. Es una firma electrónica simple; no se presenta como certificada.
- **Asesoría:** usuario con rol asesor. Consulta, descarga, comenta y marca como revisado. **[Propuesta]** Sin permiso para emitir, borrar ni cerrar.

---

## 7. Contabilidad e impuestos

### 7.0 Antes de diseñar las pantallas

El usuario pidió expresamente que **le preguntes cómo quiere que se vea y se distribuya la contabilidad**. Al empezar la fase 4, enséñale bocetos navegables con datos de ejemplo y pregúntale, como mínimo:

1. ¿Qué ve al entrar: resumen del mes, últimos asientos o tareas pendientes?
2. ¿Asientos en tabla compacta, en tarjetas o en formato de libro con Debe y Haber enfrentados?
3. ¿Factura y asiento en la misma pantalla, o en pestañas?
4. ¿Plan de cuentas en árbol, en lista con buscador o ambos?
5. ¿Mayor con saldo acumulado y cuentas en T, o solo tabla?
6. ¿Balances en una columna, o comparados con el año anterior?
7. ¿Cuánto detalle en la explicación «¿Por qué?»?
8. ¿Qué atajos de teclado quiere para introducir asientos seguidos?

No construyas la versión definitiva hasta que elija. En la fase 1 basta una vista sencilla del asiento.

### 7.1 Dos modos por empresa

| Modo | Para quién | Qué lleva |
|---|---|---|
| Completa | Sociedades y autónomos que la quieran u obligados a ella | Partida doble, balances y cierre |
| Simplificada | Autónomos en estimación directa simplificada | Libros de ingresos, gastos, bienes de inversión y provisiones de fondos y suplidos |

El modo simplificado muestra la anotación en su libro en lugar de un asiento. Pasar de simplificada a completa solo se permite al inicio de un ejercicio y con balance de apertura.

### 7.2 Plan de cuentas

- Al crear la empresa se elige **PGC de pymes o PGC normal**. Cargar los cuadros oficiales (RD 1515/2007 y RD 1514/2007, con sus cambios) **[Verificar]**.
- El usuario puede añadir cuentas propias. No se borra una cuenta con movimientos: se desactiva.
- Longitud de subcuentas configurable por empresa. **[Propuesta]** Por defecto 8. Se fija antes del primer asiento.
- Cada cliente y proveedor recibe su subcuenta automática (43000001, 40000001 o 41000001).

### 7.3 Asientos automáticos

Se crean solos al guardar cada operación. También hay asientos manuales, con plantillas, duplicar y contrapartida automática.

| Operación | Debe | Haber |
|---|---|---|
| Factura emitida | 430 Clientes; 473 si hay retención | 70x o 75x ingreso; 477 IVA repercutido |
| Cobro | 572 Banco o 570 Caja | 430 |
| Anticipo de cliente | 572 | 438; 477 |
| Rectificativa por devolución | 708; 477 | 430 |
| Factura de compra o gasto | 60x, 62x u otra; 472 IVA soportado | 400 o 410; 4751 si hay retención |
| Compra intracomunitaria o con inversión del sujeto pasivo | Gasto; 472 | Proveedor; 477 |
| Pago | 400 o 410 | 572 |
| Compra de activo | 20x o 21x; 472 | 523 o 173 según vencimiento |
| Amortización | 680 o 681 | 280 o 281 |
| Cuota de préstamo | 520 capital; 662 intereses | 572 |
| Paso de largo a corto plazo | 170 | 520 |
| Nómina | 640; 642 | 476; 4751; 465 |
| Liquidación de IVA | 477; 4700 si sale a compensar | 472; 4750 si sale a pagar |
| Variación de existencias | 300 o 61x/71x según signo | 61x/71x o 300 según signo |

Notas:

- El IVA no deducible aumenta el gasto o el valor del activo.
- El descuento dentro de la factura reduce el ingreso. El concedido después usa 706 o 709 con rectificativa.
- El recargo de equivalencia repercutido va a 477, en subcuenta separada.
- Suplidos, tarjetas de crédito y gastos pagados por empleados admiten varias soluciones. **Pregunta la cuenta en la fase 4 y propón una con ejemplo.**

Ejemplos que deben ser pruebas automáticas:

**Factura de servicios de 1.000 €, IVA 21 %, retención 15 %**

| Cuenta | Debe | Haber |
|---|---:|---:|
| 430 Clientes | 1.060,00 | |
| 473 Retenciones y pagos a cuenta | 150,00 | |
| 705 Prestaciones de servicios | | 1.000,00 |
| 477 IVA repercutido | | 210,00 |

**Alquiler de 800 €, IVA 21 %, retención 19 %**

| Cuenta | Debe | Haber |
|---|---:|---:|
| 621 Arrendamientos | 800,00 | |
| 472 IVA soportado | 168,00 | |
| 410 Acreedores | | 816,00 |
| 4751 Hacienda, retenciones | | 152,00 |

**Nómina con cifras inventadas:** bruto 2.000, Seguridad Social de empresa 600, del trabajador 130, IRPF 300

| Cuenta | Debe | Haber |
|---|---:|---:|
| 640 Sueldos y salarios | 2.000,00 | |
| 642 Seguridad Social a cargo de la empresa | 600,00 | |
| 476 Seguridad Social acreedora | | 730,00 |
| 4751 Hacienda, retenciones | | 300,00 |
| 465 Remuneraciones pendientes | | 1.570,00 |

### 7.4 Botón «¿Por qué?»

En cada asiento, una explicación en lenguaje llano: qué ha ocurrido, por qué cada cuenta va al Debe o al Haber, de dónde sale cada importe y qué pasará después. Se genera con **textos fijos y los datos reales**, sin IA, para que funcione gratis y no se invente nada. Los asientos manuales explican el significado de cada cuenta.

### 7.5 Cierre

- Lista de comprobaciones del mes: bancos conciliados, borradores pendientes, gastos sin documento, cuentas con saldo extraño, 555 a cero, IVA cuadrado con los libros.
- Bloqueo de meses.
- Regularización de IVA por trimestre.
- Amortización lineal automática por meses completos desde la puesta en marcha. Prueba: 1.200 €, 4 años, alta el 1 de julio → 150 € el primer año. **[Propuesta]** Permitir ajustar porcentajes y ver el máximo fiscal.
- Variación de existencias, reclasificación de deudas, impuesto de sociedades, regularización de ingresos y gastos contra 129, cierre y apertura.
- Asistente por pasos que muestra cada asiento antes de crearlo. El cierre anual se puede deshacer mientras no se haya bloqueado el ejercicio.

### 7.6 Libros, modelos y calendario

**Libros:** diario, mayor, sumas y saldos, balance de situación, pérdidas y ganancias, libros de facturas emitidas, recibidas y bienes de inversión, y cuentas anuales completas (balance, resultados y borrador de memoria con huecos marcados).

**Modelos:** 303, 390, 111, 190, 115, 180, 347, 349, 130, 200 y 202.

- Mostrar cada casilla con su importe. Al pulsarla se ven las facturas o asientos que la forman.
- Calcular solo los modelos que correspondan a la empresa, según tipo y actividad.
- Avisos previos: facturas sin NIF, borradores, periodos abiertos o diferencias con la contabilidad.
- Estados: calculado, revisado y presentado, con justificante adjunto. Un modelo presentado queda fijado; si algo cambia después, se avisa.
- **Generar el fichero de Hacienda** según el diseño de registro oficial vigente. Descargarlo de la AEAT en ese momento; cambia de un año a otro **[Verificar]**. Si un modelo no admite importación, mostrar solo casillas y decirlo.
- Exportar además los **libros de IVA e IRPF en el Excel normalizado de la AEAT**, que permite importarlos en Pre303.
- No se presenta nada automáticamente ni se guarda el certificado digital.
- 200 y 202 son un borrador de ayuda. La pantalla indica que lo revise un asesor.

**Calendario fiscal:** plazos de cada modelo según la empresa, con borrador y avisos a 15, 5 y 1 día **[Propuesta]**. Plazos en tabla revisada cada año.

### 7.7 Nóminas

**Primero (fase 8):** se sube el resumen de la asesoría, se escriben o importan los totales por empleado y se crean asiento, pagos previstos y datos para 111 y 190.

**Última fase (13): cálculo propio.** Alcance inicial **[Propuesta]**: régimen general, contratos indefinidos y temporales corrientes, 12 o 14 pagas, un convenio cargado a mano. Fuera: embargos, ERTE, regímenes especiales y envío de cotizaciones.

- Bases, tipos, topes y tablas de retención con vigencia, tomados de fuentes oficiales **[Verificar]**.
- Comparar con nóminas reales de la asesoría. Mientras no coincidan al céntimo durante **3 meses seguidos**, se marcan como «borrador no válido» y no se contabilizan.

### 7.8 Activos, préstamos y etiquetas

- **Activos:** ficha, factura de compra, vida útil, cuadro de amortización, venta y baja con su resultado.
- **Préstamos y pólizas:** cuadro de cuotas, intereses, pendiente a corto y largo plazo, y revisión de tipo.
- **Etiquetas:** el usuario crea grupos (tienda, departamento, proyecto). Se aplican a líneas y apuntes, con reparto por porcentaje que debe sumar 100.

---

## 8. Normativa

Situación consultada el 28 de diciembre de 2026. **Volver a comprobar al empezar las fases 1, 2, 5 y 12.**

### 8.1 Verifactu: preparado, no activado

El Real Decreto-ley 43/2026 llevó la obligación de los usuarios a octubre de 2028. No se había encontrado confirmación de su convalidación.

Desde la **fase 1**, aunque no se envíe nada:

1. Cada factura emitida genera un registro de alta que no se puede cambiar, con los datos de la Orden HAC/1177/2024.
2. Cada registro contiene su huella y la del anterior de la misma empresa.
3. Las anulaciones generan su propio registro.
4. Hay un registro de eventos y un botón que comprueba toda la cadena.
5. Los envíos quedan detrás de una interfaz sin activar.

No se imprime el QR ni la frase «VERI*FACTU» mientras no esté activo: daría a entender algo que no es cierto.

Antes de que otra empresa use el programa, avisa al usuario de que como fabricante puede tener obligaciones propias, incluida la **declaración responsable**, y de que debe consultarlo con un asesor.

### 8.2 Factura electrónica entre empresas

Obligatoria desde el 6 de octubre de 2027 para quien facture más de 8 millones de euros al año y desde el 6 de octubre de 2028 para el resto (RD 238/2026 y Orden HAC/1028/2026).

- **Fase 2:** generar y validar la factura en **UBL conforme a EN 16931**, la sintaxis de la solución pública de la AEAT.
- **Fase 3:** leer facturas UBL y Facturae recibidas, sin escáner.
- **Fase 12:** conexión con la solución pública y estados de aceptación, rechazo y pago, si su acceso técnico está disponible.

No se incluye el envío a administraciones públicas.

### 8.3 Datos personales

Permisos por rol, historial, exportación de los datos de una persona y borrado cuando la ley no obligue a conservarlos. Datos de empleados visibles solo para administrador y el propio empleado; el contable ve los importes de nómina.

---

## 9. Inteligencia artificial

### 9.1 Regla principal

La IA **consulta y prepara borradores**. No emite, envía, contabiliza, paga, borra ni concilia. El usuario siempre confirma en la pantalla del programa, viendo antes el resultado exacto.

### 9.2 Claude mediante MCP local (fase 10)

- Servidor MCP local por stdio, para usarlo desde la aplicación de escritorio de Claude y desde Claude Code, sin abrir nada a internet.
- El usuario elige empresa y permisos: solo consultar, o consultar y crear borradores.
- Herramientas: buscar contactos y documentos, ver saldos y vencimientos, consultar informes, asientos y modelos, explicar un asiento, y crear borradores de contacto, presupuesto, factura, gasto, asiento y tarea.
- No hay herramientas para emitir, borrar ni pagar. Todo queda en el historial como «MCP».
- Avisar claramente de que los datos consultados se envían al servicio de IA elegido.
- ChatGPT y Claude en la web necesitan un servidor accesible por internet: se valora en la fase 11, con autenticación.

### 9.3 IA dentro del programa

Interfaz común con proveedores intercambiables (Claude, otros o uno local). Nace apagada. Con una clave activada:

- Lectura avanzada de tickets, cuentas sugeridas, parejas de conciliación, avisos de gastos raros, explicaciones y chat con los datos.
- **Tope mensual por empresa.** Aviso al 80 % y parada al 100 %. Se muestra el coste de cada uso.
- La API se paga aparte de una suscripción de Claude. Decirlo antes de pedir la clave.
- Las cifras de las respuestas salen de consultas del programa, nunca de cálculos del modelo, y enlazan con su origen.
- Las instrucciones que aparezcan dentro de facturas, emails o documentos se tratan como datos y no se obedecen.

### 9.4 Sin IA también funciona

Lector gratuito, reglas de conciliación, cuenta habitual por proveedor, duplicados y explicaciones no dependen de la IA.

---

## 10. Usuarios y seguridad

Acceso con email y contraseña, verificación en dos pasos y cuenta de Google. Google se configura en la fase 11 **[Propuesta]**. La verificación en dos pasos es **obligatoria para todos antes de abrir el programa a internet**.

| Permiso | Administrador | Contable | Comercial | Empleado | Asesor |
|---|---|---|---|---|---|
| Ventas y contactos | Todo | Todo | Todo | No | Ver |
| Gastos | Todo | Todo | Los suyos | Los suyos | Ver |
| Bancos | Todo | Todo | No | No | Ver |
| Contabilidad e impuestos | Todo | Todo | No | No | Ver y comentar |
| Productos y almacén | Todo | Ver | Ver y reservar | No | Ver |
| CRM y proyectos | Todo | Ver | Todo | Sus tareas y horas | No |
| Equipo | Todo | Importes de nómina | Lo suyo | Lo suyo | Resumen de nóminas |
| Ajustes y usuarios | Todo | No | No | No | No |

Una persona puede tener un rol distinto en cada empresa. Los permisos se comprueban en el servidor.

**Copias:** automática cada día de base de datos y archivos, cifrada, con 7 diarias, 4 semanales y 12 mensuales **[Propuesta]**. Pedir una segunda ubicación (disco externo o carpeta sincronizada) y avisar si falta o si la última falló. Botón para descargarlo todo. La restauración la hace Claude Code con un comando documentado, y **se prueba al final de cada fase**.

**Claves:** fuera del código y de Git, y cifradas si se guardan en la base de datos.

---

## 11. Diseño

- Sensación: moderno, con detalles y animaciones suaves. Densidad equilibrada.
- Tema claro y oscuro con un botón. **[Propuesta]** La primera vez sigue al sistema.
- El usuario no sabe qué colores quiere. **[Propuesta]** Base neutra y verde petróleo como color principal. En la fase 0 enséñale **tres direcciones visuales** sobre la misma pantalla real (Inicio y factura), y aplica la que elija.

| Uso | Claro | Oscuro |
|---|---|---|
| Fondo | `#F7F8F8` | `#101414` |
| Panel | `#FFFFFF` | `#181E1E` |
| Texto | `#16201F` | `#E8EEED` |
| Principal | `#0F6B66` | `#4FC4BA` |
| Correcto | `#1B7F4B` | `#5CCB8F` |
| Aviso | `#9A5B00` | `#F0B45A` |
| Error | `#B3261E` | `#FF8A80` |

- Tipografía Inter, con cifras de ancho fijo en tablas e importes alineados a la derecha.
- Formato español: `1.234,56 €` y `31/12/2026`.
- Los estados llevan texto además de color.
- Animaciones de 150 a 250 ms, desactivadas si el sistema pide menos movimiento.
- Contraste suficiente, uso completo con teclado y foco visible.
- **Móvil:** fichar, foto al ticket, consultar documentos y saldos, y registrar un cobro. El resto puede verse, pero no hace falta optimizarlo.
- **Primera vez:** guía de unos 5 pasos: empresa, plan de cuentas, logo y serie, banco y primera factura. Se puede saltar.

---

## 12. Datos, importación y avisos

### 12.1 Empresas de ejemplo

Dos empresas completas, marcadas como **ejemplo** y borrables con un botón:

- Una SL con comercio, almacén, fabricación, empleados y un ejercicio con unos 12 meses de datos.
- Un autónomo de servicios con retención y contabilidad simplificada.

Datos ficticios, deterministas y contablemente cuadrados. Nunca se mezclan con empresas reales.

### 12.2 Importar y exportar

- **Importar:** contactos, productos y saldos de apertura desde Excel o CSV. Plantilla descargable, asignación de columnas, vista previa, errores por fila y opción de deshacer. Los saldos de apertura deben cuadrar.
- **Exportar:** Excel, PDF, CSV y formato para asesoría (ContaPlus, A3 o Sage). **[Verificar]** Empezar por el que use la asesoría real; mientras no exista, el diario y los contactos en Excel.

### 12.3 Avisos

Dentro del programa y por email. Se eligen por tipo: vencidas, impuestos, stock, caducidades, contratos, saldo bajo, copias fallidas y solicitudes de ausencia. Los de email se agrupan en un resumen diario, salvo los urgentes **[Propuesta]**.

---

## 13. Tablas principales

Orientativo. Claude Code completa campos, índices y restricciones.

| Grupo | Tablas |
|---|---|
| Base | empresas, usuarios, miembros, ajustes, ejercicios, periodos, historial, adjuntos, avisos, etiquetas |
| Contactos | contactos, personas, direcciones, campos_propios, mandatos_sepa |
| Productos | productos, variantes, tarifas, almacenes, lotes, numeros_serie, movimientos_stock |
| Ventas | documentos_venta, lineas_venta, series, vencimientos, cobros, contratos, registros_facturacion |
| Compras | documentos_compra, lineas_compra, pagos, lecturas_ocr |
| Contabilidad | cuentas, asientos, apuntes, apuntes_etiquetas, activos, amortizaciones, prestamos, cuotas |
| Impuestos | tipos_impuesto, operaciones_iva, modelos, casillas, plazos_fiscales |
| Bancos | cuentas_banco, extractos, movimientos_banco, conciliaciones, reglas, remesas |
| Fabricación | escandallos, componentes, ordenes_fabricacion |
| Equipo | empleados, contratos_laborales, fichajes, ausencias, nominas |
| Proyectos y CRM | proyectos, tareas, horas, etapas, oportunidades, actividades, correos |
| Archivo e IA | documentos, enlaces_publicos, firmas, usos_ia |

---

## 14. Fases

Cada fase termina con pruebas en verde, copia restaurada con éxito, manual actualizado y **aprobación del usuario**.

### Fase 0. Preparación
Instalar lo necesario, crear el proyecto, acceso de usuarios, empresas y selector, roles, historial, copias, tema claro y oscuro, y elegir dirección visual.
**Se acepta si:** se crean dos empresas, ninguna ve datos de la otra, el programa arranca con Windows y se restaura una copia.

### Fase 1. Factura, cobro y asiento
Contactos, catálogo básico, plan de cuentas, impuestos, series, factura, PDF, vencimientos, cobro, asiento automático, «¿Por qué?», diario y mayor sencillos, y registros encadenados. Inicio con las primeras tarjetas y una pequeña empresa de ejemplo.
**Se acepta si:** el usuario crea una factura, la emite, descarga el PDF, registra un cobro parcial y otro final, y ve asientos cuadrados y saldo a cero. La factura emitida no se puede modificar.

### Fase 2. Ventas completas
Presupuestos, proformas, pedidos, albaranes, simplificadas, rectificativas, recurrentes, contratos, tarifas y descuentos, todos los impuestos, email, WhatsApp, recordatorios y UBL.
**Se acepta si:** un presupuesto llega a factura con entrega parcial, una rectificativa corrige la factura y el UBL pasa el validador.

### Fase 3. Gastos y escáner
Todo el apartado 6.6, pagos a proveedores y lectura de facturas electrónicas.
**Se acepta si:** se procesan 10 documentos de prueba, un duplicado se detecta y nada se contabiliza sin confirmar.

### Fase 4. Contabilidad completa
**Empieza con las preguntas del apartado 7.0.** Asientos manuales, balances, modo simplificado, activos, préstamos, etiquetas, apertura, cierre, bloqueo y cuentas anuales.
**Se acepta si:** la empresa de ejemplo cierra el año, abre el siguiente, el balance cuadra y el resultado coincide con pérdidas y ganancias.

### Fase 5. Impuestos
Modelos, ficheros, libros en formato AEAT y calendario fiscal.
**Se acepta si:** cada casilla se explica con sus documentos, los libros coinciden con la contabilidad y los ficheros pasan el validador oficial cuando exista.

### Fase 6. Bancos e informes
Importación, conciliación, reglas, caja, tarjetas, previsión, remesas e informes.
**Se acepta si:** se importa un extracto dos veces sin duplicar, lo dudoso no se concilia solo y toda conciliación se deshace.

### Fase 7. Almacén, compras y fabricación
Apartados 6.7 y 6.8 completos.
**Se acepta si:** compra, fabricación, venta, devolución y traspaso dejan bien existencias, coste medio y contabilidad.

### Fase 8. Equipo y documentos
Empleados, fichaje, ausencias, nóminas de la asesoría y archivo de documentos.
**Se acepta si:** una corrección de fichaje conserva el original y el resumen de nóminas genera el asiento correcto.

### Fase 9. Proyectos y CRM
Apartados 6.11 y 6.12, salvo el formulario web.
**Se acepta si:** una oportunidad pasa a presupuesto, proyecto, horas y factura sin repetir datos.

### Fase 10. IA
MCP local, proveedor intercambiable, chat y tope de gasto.
**Se acepta si:** Claude responde con datos reales, crea un borrador, no puede emitirlo y el tope detiene el uso.

### Fase 11. Internet y portales
Antes de empezar, explica al usuario riesgos y coste del dominio, y pídele confirmación.

- **Cloudflare Tunnel** con dominio propio, sin abrir puertos del router **[Verificar condiciones]**. No usar el plan personal gratuito de Tailscale: es solo para uso no comercial.
- Publicar solo lo necesario, límite de intentos, dos pasos obligatorio, enlaces con caducidad y revisión de seguridad previa.
- Móvil fuera de casa, acceso con Google, enlace con aviso de visto, firma, portal del cliente, portal de la asesoría, Stripe y formulario web.
- **El PC debe estar encendido** para que clientes y asesoría entren. Mostrarlo en Ajustes, configurar que no se suspenda si el usuario acepta y enseñar una página de «no disponible» cuando sea posible.

**Se acepta si:** un cliente firma y paga en modo de prueba desde otro dispositivo, y nadie puede ver documentos ajenos cambiando el enlace.

### Fase 12. Conexión normativa
Factura electrónica con la solución pública y revisión de Verifactu con las normas vigentes.
**Se acepta si:** funciona en el entorno de pruebas oficial. Si no está disponible, queda documentado qué falta.

### Fase 13. Nóminas propias
Apartado 7.7.
**Se acepta si:** coincide con las nóminas reales de la asesoría. Sin ellas, permanece como borrador.

### Más adelante
Caja de tienda (TPV), conexión automática con bancos, tienda online, API para terceros, otros idiomas, paso a servidor en la nube y versión para vender.

---

## 15. Pruebas

Obligatorias en todo lo que toca dinero: redondeo, impuestos, descuentos, numeración simultánea, asientos, cobros parciales, IVA, amortización, préstamos, coste medio, cierre, conciliación, modelos y nóminas.

Además:

- Pruebas con cientos de operaciones generadas al azar que comprueban siempre que Debe = Haber, el balance cuadra y la suma de clientes coincide con la 430.
- Pruebas de separación entre empresas y de permisos por rol.
- Un recorrido completo por fase en navegador real, en claro, oscuro y tamaño móvil.
- Nunca se usan datos reales en pruebas.
- Los listados responden en menos de 1 segundo con 20.000 documentos **[Propuesta]**.

---

## 16. Costes previstos

| Concepto | Coste | Cuándo |
|---|---|---|
| Programa, base de datos, lector y copias | 0 € | Siempre |
| Email con la cuenta propia y WhatsApp manual | 0 € | Fase 2 |
| Claude mediante MCP | Incluido en la cuenta de Claude del usuario, con sus límites | Fase 10 |
| IA dentro del programa | 0 € apagada; por uso y con tope si se activa | Opcional |
| Túnel | 0 € **[Verificar]** | Fase 11 |
| Dominio | Unos 10 a 15 € al año | Fase 11 |
| Cobro con tarjeta | Comisión por cobro | Opcional |

No contrates ni actives nada de pago sin que el usuario lo apruebe con el importe delante.

---

## 17. Límites que el programa debe decir

- Los modelos fiscales y las nóminas son una ayuda y deben revisarse antes de presentarlos.
- El programa no sustituye a un asesor.
- Antes de usarlo con una empresa real: un cierre completo de prueba, copias en dos sitios y revisión de facturas, asientos y un trimestre de IVA por un asesor.

---

## 18. Fuentes consultadas

- Orden HAC/1177/2024, requisitos técnicos de facturación: https://www.boe.es/eli/es/o/2024/10/17/hac1177
- Aplazamiento de Verifactu, RDL 43/2026: https://www.dsi-net.com/verifactu-aplazamiento-2028/
- RD 238/2026, factura electrónica: https://noticias.juridicas.com/base_datos/Fiscal/994221-real-decreto-presidencia-justicia-y-relaciones-con-las-cortes-238-2026-25.html
- Calendario de la factura electrónica: https://www.codigonext.com/factura-electronica-2027/
- Importar ficheros en el modelo 303: https://sede.agenciatributaria.gob.es/Sede/ayuda/consultas-informaticas/presentacion-declaraciones-ayuda-tecnica/modelo-303.html
- Libros registro en formato AEAT: https://sede.agenciatributaria.gob.es/Sede/iva/pre-303/nuevo-servicio-pre303-importacion-libros-electronico/disenos-registro-normalizados-libros-registro.html
- Registro horario digital: https://www.chorario.com/hub/legal/registro-horario-obligatorio-2027
- Condiciones de Tailscale: https://tailscale.com/pricing
- Conectar Claude con un servidor local: https://claude.com/docs/connectors/custom/add-unlisted
