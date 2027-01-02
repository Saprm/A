# Decisiones

| Fecha | Decisión | Motivo | ¿Reversible? |
|---|---|---|---|
| 29/12/2026 | TypeScript 6.0.3 y ESLint 9, no las últimas (7 y 10) | Las reglas de revisión de Next.js 16 aún no admiten las últimas | Sí |
| 29/12/2026 | La empresa va en la dirección de la página, no solo en una preferencia guardada | Con dos pestañas abiertas en dos empresas, así es imposible guardar algo en la que no toca | Sí |
| 29/12/2026 | El programa entra en la base de datos con un usuario sin permisos para saltarse la separación entre empresas | Si una pantalla tuviera un fallo, la base de datos seguiría impidiendo ver datos ajenos | Sí, pero no conviene |
| 29/12/2026 | El historial lo escribe la propia base de datos | No se puede olvidar ni falsificar desde el programa | Sí, pero no conviene |
| 29/12/2026 | La primera persona que se registra es la propietaria del programa. Solo ella gestiona las copias | Una copia contiene todas las empresas, y el administrador de una no debe ver las demás | Sí |
| 29/12/2026 | Después de la primera persona nadie puede registrarse por su cuenta: la da de alta un administrador | Evita accesos no deseados | Sí |
| 29/12/2026 | La copia de cada día se hace en cuanto el PC está encendido, no a una hora fija | Un PC de casa puede estar apagado de madrugada | Sí |
| 29/12/2026 | Restaurar crea una base de datos nueva, la comprueba y solo entonces la cambia por la actual, que se conserva | Si la copia estuviera dañada no se pierde nada | Sí |
| 29/12/2026 | El programa solo escucha en el propio PC | Nadie de la red puede entrar hasta la fase 11 | Sí |
| 29/12/2026 | Plan contable y modo de contabilidad se preguntan en las fases 1 y 4 | Antes no harían nada, y no se muestran opciones sin efecto | Sí |
| 29/12/2026 | El programa y sus datos se instalan en el ordenador sufian-HP | Lo eligió el usuario | Sí, moviendo una copia |
| 29/12/2026 | Diseño C, "Amplia": menú estrecho de iconos con nombre, letra grande y la cifra clave sobre un bloque de color | Lo eligió el usuario entre tres | Sí |
| 29/12/2026 | Una copia lleva también el secreto del programa, cifrado con el resto | Sin él, al restaurar en otro PC dejaría de funcionar la verificación en dos pasos | Sí |
| 29/12/2026 | Un NIF de sociedad que no pasa la comprobación habitual avisa, pero deja continuar | Hacienda no publica ese cálculo | Sí |
| 29/12/2026 | Se rechazan códigos postales de Canarias, Ceuta y Melilla | El programa solo cubre territorio con IVA | Sí |
| 29/12/2026 | El botón «Nuevo» y los avisos aparecerán en la fase 1 | En la fase 0 no tendrían nada que ofrecer | Sí |
| 29/12/2026 | El programa arranca como tarea de Windows al encender, sin iniciar sesión | Así las copias se hacen aunque nadie entre | Sí |
| 29/12/2026 | Versión de prueba en internet, provisional, en Render (plan gratuito, Fráncfort) y solo con datos inventados | El usuario está fuera de casa y lo ha pedido. El destino definitivo sigue siendo sufian-HP | Sí |
| 29/12/2026 | En esa versión: invitación para crear el primer usuario, dos pasos obligatorios y sin copias | La dirección es pública y la especificación exige dos pasos en internet. Allí el disco se borra solo | Sí |
| 31/12/2026 | Animaciones en botones, menús, ventanas, avisos y cambios de pantalla, de 150 a 250 ms, en `globals.css` y `src/componentes/movimiento.tsx` | Lo pidió el usuario al probar la fase 0. Se quitan solas si el dispositivo pide menos movimiento | Sí |
| 31/12/2026 | Al pulsar se marca la opción y aparece el hueco de la pantalla sin esperar al servidor; las pantallas vistas se recuerdan 30 segundos | El usuario notaba retraso: se tardaba entre 830 y 1.111 ms con un servidor lento, y ahora unos 30. Cualquier cambio guardado vacía lo recordado | Sí |
| 31/12/2026 | Todo un 12 % más pequeño en ordenador y un 6 % en móvil, con títulos, botones y espacios más compactos. La cifra única está en `globals.css` (`html { font-size }`) | Al usuario le parecía todo demasiado grande | Sí |
| 31/12/2026 | El PDF se dibuja con una biblioteca ligera (pdfkit) y no con un navegador | Se hace al momento, no obliga a instalar un navegador entero y sale igual en cualquier equipo | Sí |
| 31/12/2026 | El PDF de una factura emitida se guarda como archivo, entra en las copias y, si falta, se rehace idéntico con los datos fijados al emitir | La factura no puede cambiar aunque después cambien el cliente, el logo o la empresa | Sí |
| 31/12/2026 | Los productos van a la cuenta 700 y los servicios a la 705 | Es la cuenta que corresponde a cada uno. Elegir otra por producto llega en la fase 4 | Sí |
| 31/12/2026 | Los asientos se numeran por orden de creación dentro de cada año | Un asiento con fecha anterior no obliga a renumerar | Sí |
| 31/12/2026 | Anular un cobro no borra nada: añade el asiento contrario con fecha de hoy | Queda constancia de lo ocurrido | Sí |
| 31/12/2026 | Para emitir hacen falta NIF y domicilio completos de las dos partes, y la fecha no puede ser futura ni anterior a la última emitida de la serie | Contenido obligatorio de la factura y numeración correlativa | Sí |
| 31/12/2026 | Un NIF dudoso o repetido avisa y deja continuar | Puede haber casos legítimos, y el control de sociedades no tiene fuente oficial | Sí |
| 31/12/2026 | Registro encadenado de cada factura, sin enviarlo a Hacienda | Lo pide la especificación. Se conecta en la fase 12 | Sí |
| 31/12/2026 | Los listados se exportan en CSV, que abre Excel | Es lo más sencillo. Excel y PDF llegan con los informes | Sí |
| 31/12/2026 | Sin campana de avisos: lo vencido sale en Inicio | De momento no habría otros avisos | Sí |
| 31/12/2026 | Las tarjetas de Inicio elegidas se recuerdan en cada dispositivo | En el móvil y en el ordenador pueden interesar cosas distintas | Sí |
| 31/12/2026 | La comparación con el mes pasado llega hasta el mismo día | Comparar medio mes con uno entero engaña | Sí |
| 31/12/2026 | Solo se pueden borrar de verdad las empresas de ejemplo | Las demás van a la papelera | Sí |
| 31/12/2026 | Las tablas que solo admiten añadir (asientos, apuntes, registros) no van al historial | Ya no se pueden cambiar ni borrar: el historial repetiría lo mismo | Sí |
| 31/12/2026 | El cuadro oficial de cuentas se muestra plegado por grupos | Son entre 779 y 913 cuentas | Sí |
| 31/12/2026 | Se puede elegir el tipo de descuento (comercial, pronto pago, rappel, promoción u otro) en cada línea y en toda la factura. Sale en el resumen, en la ficha y en el PDF, y no cambia el asiento | Lo pidió el usuario. El apartado 7 de la especificación dice que el descuento dentro de la factura reduce el ingreso, y que las cuentas 706 y 709 son para los concedidos después | Sí |
| 31/12/2026 | La fase 2 se publica en cuatro partes | Son muchas cosas: así el usuario prueba cada una según llega | Sí |
| 31/12/2026 | Las rectificativas van siempre por diferencias, con signo, y nacen con todo en negativo para dejar solo lo que se corrige | La ley permite las dos formas. Esta enseña justo lo que cambia y no toca la original | Sí |
| 31/12/2026 | Cada rectificativa corrige una sola factura | Un rappel de varias facturas se hace factura a factura. La ley permite juntarlas: se añadirá si hace falta | Sí |
| 31/12/2026 | El saldo lo lleva la factura original. Si ya estaba cobrada, se registra el dinero devuelto | Un solo sitio donde mirar lo que debe el cliente, igual que la cuenta 430 | Sí |
| 31/12/2026 | Devolución y descuento posterior van a la 708, pronto pago a la 706 y rappel a la 709. Un error se corrige en la 700 o 705 | Plan General de Contabilidad, quinta parte. Un error no es una devolución | Sí |
| 31/12/2026 | Las rectificativas por impago o concurso no están | Tienen plazos y avisos a Hacienda propios (art. 80 Tres y Cuatro). Encajan con los impuestos, en la fase 5 | Sí |
| 31/12/2026 | Cambiar un ticket por una factura completa no está. Se corrige el ticket entero y se hace la factura | Poco frecuente, y ya hay una forma correcta de hacerlo | Sí |
| 31/12/2026 | Los tickets sin cliente van a la subcuenta general de clientes, 43000000 | No hay a quién abrirle una propia | Sí |
| 31/12/2026 | El límite de los tickets empieza en 400 € y se cambia a 3.000 € en Ajustes | Depende de la actividad, y 400 € siempre es correcto | Sí |
| 31/12/2026 | El recargo de equivalencia se marca en la ficha del cliente y se aplica solo en líneas de producto | Artículos 156 y 161 de la Ley 37/1992. El 1,75 % del tabaco no se ofrece | Sí |
| 31/12/2026 | El programa avisa si vendes fuera con IVA español, pero no lo cambia solo | Puede ser correcto, por ejemplo con un particular | Sí |
| 31/12/2026 | PostgreSQL sin compilación de consultas (JIT) | Con 20.000 facturas tardaba más en compilar que en buscar | Sí |
| 31/12/2026 | Presupuestos, proformas, pedidos y albaranes van en tablas aparte de las facturas | No llevan asiento ni registro y sí se pueden cambiar. Así nada de lo suyo debilita la protección de las facturas | Sí |
| 31/12/2026 | Cada línea recuerda de qué línea sale, y de ahí se calcula lo servido y lo facturado | Permite entregar y facturar en parte, saltar pasos y no facturar dos veces | Sí |
| 31/12/2026 | Lo que está en un borrador ya cuenta como pasado; servido y facturado, solo al entregar o emitir | Evita dos borradores de factura con lo mismo | Sí |
| 31/12/2026 | Una proforma no gasta el presupuesto del que sale | Es solo una vista previa de la factura | Sí |
| 31/12/2026 | El estado «visto» llega con el enlace para el cliente, en la fase 11 | Sin ese enlace no hay forma de saberlo | Sí |
| 31/12/2026 | El número se da al terminar el borrador y se conserva al volver a abrirlo | El cliente ya lo conoce | Sí |
| 31/12/2026 | Un presupuesto nuevo vale 30 días, y se puede cambiar o quitar | Es lo habitual | Sí |
| 31/12/2026 | No se juntan albaranes de meses distintos ni con condiciones distintas | Artículo 13 del RD 1619/2012, y una factura solo tiene un descuento general y una retención | Sí |
| 31/12/2026 | Una tarifa es un descuento sobre el catálogo más precios propios de algunos productos. Se elige en la ficha del cliente | Cubre lo normal sin mantener una lista de precios entera por cliente | Sí |
| 31/12/2026 | La tarifa solo propone el precio al elegir un producto: no cambia líneas ya puestas ni documentos hechos | Un precio no debe cambiar sin que la persona lo vea | Sí |
| 31/12/2026 | Los portes son líneas con el IVA de los productos. Si hay varios tipos, se reparten según lo que vale cada uno, y van a la cuenta 700 | Artículo 78.Dos.1.º de la Ley 37/1992: forman parte de lo que se cobra por la mercancía | Sí |
| 31/12/2026 | Un suplido es un tipo de línea: suma al total, pero queda fuera de la base, el IVA, la retención y los descuentos. Se apunta en la 440, Deudores. **Cuenta elegida por el usuario el 31/12/2026** | Artículo 78.Tres.3.º de la Ley 37/1992. El Plan no dice qué cuenta usar | Sí |
| 31/12/2026 | Un ticket no admite suplidos, y una factura no puede llevar solo suplidos | El suplido exige que el recibo esté a nombre del cliente, y sin una venta propia no hay nada que facturar | Sí |
| 31/12/2026 | Los contratos y las cuotas son lo mismo: un documento que hace una factura cada 1, 2, 3, 6 o 12 meses | Una sola cosa que aprender | Sí |
| 31/12/2026 | Las facturas de un contrato se preparan en borrador al abrir Inicio, las facturas o los contratos. No las hace una tarea nocturna | El programa puede estar apagado, y así todo pasa por los permisos de una persona. Si se retrasa, se hacen todas las que falten con su fecha | Sí |
| 31/12/2026 | Al dar de alta un contrato con fecha pasada, las cuotas anteriores no se facturan | Lo más probable es que ya se cobraran de otra manera | Sí |
| 31/12/2026 | Un contrato de fin de mes cobra el último día en los meses cortos | Del 31 de enero pasa al 28 de febrero y vuelve al 31 de marzo | Sí |
| 31/12/2026 | Renovar un contrato puede subir los precios en un porcentaje. Los suplidos no suben | Se cobran por lo que costaron | Sí |
| 31/12/2026 | La factura electrónica se descarga como UBL con la norma europea EN 16931, sin las extensiones españolas (anexo I de la Orden HAC/1028/2026) | El anexo es de octubre de 2026 y no hay validador disponible para él. Se añade en la fase 12, antes de que sea obligatorio | Sí |
| 31/12/2026 | Antes de entregarla se comprueba con los esquemas de OASIS y las reglas oficiales europeas (paquete `beleglint`). Si falla, no se descarga y se dice por qué | Nadie se lleva un archivo que otro programa vaya a rechazar | Sí |
| 31/12/2026 | Los tickets y los borradores no tienen factura electrónica | Artículo 4 del RD 238/2026 | Sí |
| 31/12/2026 | En el UBL, el recargo de equivalencia va sumado al tipo (26,2 %), la retención como importe ya pagado y el suplido como línea exenta por el artículo 79.c de la Directiva, siempre con una nota que lo explica | La norma europea no tiene sitio propio para ellos, y así los totales cuadran. Con el anexo español irán en su campo | Sí |
| 31/12/2026 | El email sale desde el correo del propio usuario: Gmail u otro servidor, siempre con conexión cifrada | No cuesta nada y el cliente ve y responde a su dirección | Sí |
| 31/12/2026 | Antes de guardar la cuenta de correo se comprueba que se puede entrar en ella. La contraseña se guarda cifrada, atada a su empresa, y no aparece ni en el historial | Apartado de claves de la especificación. La llave está fuera de la base de datos y viaja en las copias cifradas | Sí |
| 31/12/2026 | WhatsApp se abre con el mensaje escrito, y lo envía la persona. El PDF lo añade ella | El envío automático es un servicio de pago de WhatsApp. Se anota que se abrió, no que se envió | Sí |
| 31/12/2026 | El programa propone el recordatorio de pago, pero nunca lo manda solo. Vuelve a proponerlo a los 14 días, con otro texto | Un recordatorio equivocado molesta a un cliente que ya ha pagado | Sí |
| 31/12/2026 | Los envíos solo se pueden añadir, no cambiar, y por eso no tienen historial aparte | Ya son un registro | Sí |
| 31/12/2026 | El resultado de VIES se guarda con su fecha y su número, y avisa si el NIF ha cambiado después. No impide facturar | El registro europeo falla a menudo, y la decisión es de la persona | Sí |
| 31/12/2026 | Los archivos de un contacto ocupan 8 MB como mucho y se guardan en la carpeta de datos, que entra en las copias | La base de datos no crece sin necesidad | Sí |
| 31/12/2026 | En la versión de prueba en internet el email está apagado | Render bloquea el envío en su plan gratuito, y ahí no conviene escribir una contraseña de verdad | Sí |
| 31/12/2026 | Las pruebas se pueden repartir con `PARTE=1`, `PARTE=2`…, cada una con su base de datos | Tardan mucho menos | Sí |
| 01/01/2027 | Al pulsar otra cosa mientras un documento se guarda, manda lo que se ha pulsado: la dirección de la página ya no cambia. Pedir otro documento nuevo vacía el editor al momento, y el anterior queda en borrador | Con la web lenta, el programa devolvía al documento anterior (avisado por el usuario) | Sí |
| 01/01/2027 | Los enlaces no preparan la pantalla por adelantado. Al pulsar, se ve al momento la silueta de la pantalla que llega | Cada pantalla lanzaba hasta 15 peticiones y, en un servidor pequeño, lo pulsado esperaba detrás sin que se notara (avisado por el usuario, en el móvil) | Sí |
| 01/01/2027 | Se puede confirmar un documento mientras se guarda. Lo que falte se dice al terminar de guardar | En la web lenta decía que faltaba el cliente ya elegido y obligaba a repetir | Sí |
| 01/01/2027 | Un gasto se guarda en borrador y solo llega a la contabilidad al confirmarlo. Al confirmar recibe un número propio, G27-0001 | Lo pide el apartado 6.6. El número del proveedor no sirve para ordenar los gastos propios | Sí |
| 01/01/2027 | Un gasto confirmado se corrige con «Corregir»: se hace el asiento contrario, con la misma fecha, y vuelve a borrador con su número | Es un documento de otro: corregir un error propio al copiarlo no necesita una rectificativa. Nada se borra | Sí |
| 01/01/2027 | La fecha del asiento es la del documento | Es cuando nace la deuda | Sí |
| 01/01/2027 | Cada gasto tiene una sola fecha límite de pago, y admite varios pagos | Cubre lo normal con una casilla | Sí |
| 01/01/2027 | Un abono del proveedor se apunta con el total en negativo | Un solo formulario para todo | Sí |
| 01/01/2027 | «Sin IVA» vale para lo exento y lo no sujeto | En una compra, las dos cosas se contabilizan igual. La fase 5 lo volverá a mirar para los libros de IVA | Sí |
| 01/01/2027 | Compras a la Unión Europea y con inversión del sujeto pasivo: el IVA se calcula y va a la 472 y a la 477, sin sumar al total | Artículos 13, 71 y 84 de la Ley 37/1992 y apartado 7.3 | Sí |
| 01/01/2027 | El IVA se puede descontar entero, la mitad, nada u otra parte. Lo que no se descuenta se suma al gasto | Artículo 95 de la Ley 37/1992 para los vehículos, y apartado 7.3 | Sí |
| 01/01/2027 | La parte mayor del gasto decide la cuenta del proveedor: 400 si es mercancía, 523 o 173 si dura años, 410 lo demás | Definiciones del Plan General de Contabilidad | Sí |
| 01/01/2027 | Sin los datos fiscales de la empresa, el ticket avisa de que su IVA puede no ser deducible, pero deja decidir | Lo pide el apartado 6.6. Artículos 97 de la Ley 37/1992 y 7 del RD 1619/2012 | Sí |
| 01/01/2027 | Un ticket sin proveedor solo se confirma si no se descuenta su IVA | Para descontarlo hay que saber de quién es la factura | Sí |
| 01/01/2027 | Si parece repetido, no deja confirmar hasta marcar que no lo es. El número se compara sin guiones, espacios ni mayúsculas | Pagar dos veces es el error más caro, y a veces sí hay dos compras iguales | Sí |
| 01/01/2027 | La cuenta habitual de un proveedor es la de su último gasto confirmado | Basta con corregirla una vez para que la aprenda | Sí |
| 01/01/2027 | Con el total y el tipo de IVA, el programa saca la base y la retención | Es lo que menos hay que escribir. En cuanto se cambia una cifra a mano, manda la escrita | Sí |
| 01/01/2027 | Un empleado o un comercial apunta, confirma y corrige sus gastos y no ve los de otros. Pagar y anular pagos es del administrador y del contable | Apartado 10 de la especificación | Sí |
| 01/01/2027 | Los documentos se leen dentro del navegador, con Tesseract y pdf.js, y las piezas las sirve el propio programa | Gratis, sin enviar nada a otra empresa, y el servidor gratuito no tiene memoria para hacerlo. La primera vez se descargan unos 7 MB | Sí |
| 01/01/2027 | El escáner entiende las facturas con reglas fijas, sin IA: prueba qué bases, cuotas y retención suman un total que aparece en el papel | Así unas cifras comprueban a otras. La IA se decide en la fase 10 | Sí |
| 01/01/2027 | Cada archivo subido abre un borrador de gasto. Nunca se confirma solo ni se da de alta solo al proveedor: se ofrece crearlo con sus datos ya puestos | Apartado 6.6: nada se contabiliza sin confirmar | Sí |
| 01/01/2027 | El tipo de gasto se copia del último gasto de ese proveedor. Si es nuevo, se adivina por palabras del documento y queda marcado para comprobar | Apartado 6.6 | Sí |
| 01/01/2027 | Un archivo repetido se reconoce por su contenido, aunque cambie de nombre. Se guarda igualmente, marcado, y no deja confirmarlo sin decir que no está repetido | A veces se sube dos veces a propósito, por ejemplo tras enviar el primero a la papelera | Sí |
| 01/01/2027 | El PDF se dibuja en la pantalla, no se abre. Si se pide el archivo, se descarga | Un archivo ajeno puede traer trampas | Sí |
| 01/01/2027 | Un NIF mal leído en una foto solo se corrige si el resultado cumple su dígito de control, y queda marcado | Confundir un 8 con una B es lo más normal en un ticket | Sí |
| 01/01/2027 | Las facturas electrónicas en XML se leen enteras en el servidor. Se rechazan las que traen varias facturas, otra moneda o instrucciones incrustadas | Apartado 8.2. Son los casos que no se pueden apuntar como un solo gasto en euros | Sí |
| 01/01/2027 | Un empleado que sube un documento que ya subió otra persona recibe el aviso, pero no puede abrir el gasto ajeno | Apartado 10 | Sí |
| 02/01/2027 | Lo que paga un empleado de su bolsillo se le debe en la cuenta 465, con una subcuenta para cada persona | Lo eligió el usuario el 01/01/2027, antes que la 410 | Sí |
| 02/01/2027 | Lo que adelanta un socio o administrador va a la 551, y lo que adelanta un autónomo en su propio negocio, a la 550 | Definiciones del Plan General de Contabilidad: el titular y los socios no son personal | Sí |
| 02/01/2027 | Al confirmar un gasto pagado por una persona se hacen dos asientos: el del gasto, con su proveedor, y el pago, contra la cuenta de la persona | El proveedor queda a cero y la deuda pasa a quien ha puesto el dinero | Sí |
| 02/01/2027 | El kilometraje y las dietas son un gasto sin proveedor ni IVA, en la cuenta 629, y no salen como pendientes de pago: se ven en «Por devolver» | La 629 incluye los gastos de viaje del personal. Se deben a una persona, no a un proveedor | Sí |
| 02/01/2027 | El programa propone el límite que no tributa y avisa de lo que pasa de ahí, pero deja pagarlo | Pagar más es legal. El exceso tiene que ir en la nómina, y eso lo hace la gestoría hasta la fase 13 | Sí |
| 02/01/2027 | No se confirma un desplazamiento sin día, lugar y motivo | Artículo 9 del Reglamento del IRPF: es la empresa quien tiene que demostrarlo | Sí |
| 02/01/2027 | El hotel, los peajes y el aparcamiento se apuntan aparte, con su ticket, como pagados por la persona | Hace falta su justificante, y pueden llevar IVA | Sí |
| 02/01/2027 | La devolución de dinero es de la persona, no de cada gasto: se devuelve todo o una parte de lo que se le debe | Es lo que se hace: una transferencia por varios tickets | Sí |
| 02/01/2027 | Un empleado solo puede apuntar a su nombre, ve lo que se le debe y no puede apuntar que se le ha devuelto. Si ya se le ha devuelto, tampoco puede reabrir el gasto | Apartado 10 de la especificación | Sí |
| 02/01/2027 | Un gasto que se repite se prepara en borrador al entrar en el programa, con el importe del último confirmado y sin número | Apartado 6.6: nada se contabiliza sin confirmar. Si sube la cuota, basta con corregirla una vez | Sí |
| 02/01/2027 | Al reanudar un gasto en pausa no se preparan los que tocaban durante la pausa | Se pausó porque no llegaban | Sí |
| 02/01/2027 | Si llega la factura de un gasto que el programa ya había preparado, con 15 días de margen, avisa de que puede estar repetido | Es fácil escanearla sin acordarse del borrador | Sí |
| 02/01/2027 | Repartir por porcentaje parte la base y el IVA, y el céntimo que sobre va a la parte mayor | Así el total no cambia | Sí |
| 02/01/2027 | La fase 4 sigue las nueve elecciones de los bocetos: «1A 2B 3A 4A 5A 6B 7C 8A 9A». Resumen del mes al entrar; asientos en tarjetas con todas sus cuentas; factura y asiento juntos; plan en árbol; movimientos en tabla y en T; balance con el año anterior; «¿Por qué?» corto; Intro, = y Ctrl+Intro; una cuenta 520 por tarjeta | Lo eligió el usuario | Sí |
| 02/01/2027 | Las tarjetas de crédito usan la 5201, «Deudas a corto plazo por crédito dispuesto», con una subcuenta para cada una | Dentro de la 520 elegida, la 5200 es para préstamos | Sí |
| 02/01/2027 | El balance y las pérdidas y ganancias usan el modelo de pymes, también con el plan normal. A las cuentas que ese modelo no nombra se les ha buscado sitio en el modelo abreviado o por lo que dice su definición; en el código llevan «†» | Así ninguna cuenta se queda fuera y el balance cuadra siempre. Las cuentas anuales llegan en la parte 3 | Sí |
| 02/01/2027 | El resultado de otros años sale en su línea aunque todavía no se hayan cerrado | Sin eso el balance no cuadraría hasta hacer el cierre | Sí |
| 02/01/2027 | El IVA del resumen es lo apuntado desde que empezó el trimestre. No es la declaración | La declaración es de la fase 5 | Sí |
| 02/01/2027 | Cerrar un mes avisa de lo que falta, pero deja cerrarlo. Solo se cierran meses terminados, en cualquier orden | Lo que falta puede no llegar nunca. Apartado 7.5 | Sí |
| 02/01/2027 | El mes cerrado lo protege la propia base de datos, no solo las pantallas | Así vale también para tareas automáticas y fases futuras | Sí |
| 02/01/2027 | Un asiento a mano se cambia entero dentro de su mismo año. Deshacerlo añade el contrario con la misma fecha, no lo borra | Línea 101 de la especificación, y la numeración del diario no puede tener huecos | Sí |
| 02/01/2027 | En el asiento de una factura emitida solo se cambia la cuenta de ingreso | Línea 101 de la especificación | Sí |
| 02/01/2027 | Al escribir «banco» en un asiento sale primero la 572, y en un gasto la 626 | En un asiento es donde está el dinero. En un gasto, la comisión | Sí |
| 02/01/2027 | La amortización se cuenta por meses completos: un bien que empieza a usarse a mitad de mes empieza a contar el mes siguiente | Apartado 7.5. 1.200 € a 4 años desde el 1 de julio dan 150 € el primer año | Sí |
| 02/01/2027 | Las sociedades ven los máximos de la tabla de la Ley 27/2014 y los autónomos los de la tabla simplificada de 1998. Se puede pasar del máximo, con aviso | Apartado 7.5: permitir ajustar y ver el máximo fiscal. Son las dos tablas vigentes | Sí |
| 02/01/2027 | Cambiar los años o el valor final de un activo vale de aquí en adelante | El plan de pymes trata los cambios de estimación hacia delante, sin tocar lo ya apuntado | Sí |
| 02/01/2027 | Un asiento de amortización por activo y año como mínimo, apuntado a mano con un botón y no solo | Se ve antes de hacerlo y se puede deshacer | Sí |
| 02/01/2027 | Si el activo se vendió con factura, lo cobrado se quita de la cuenta de ventas y va al resultado del activo | Vender una máquina no es una venta de la actividad, y el IVA ya lo lleva la factura | Sí |
| 02/01/2027 | Un préstamo tiene dos cuentas, 5200 y 170, y las cuotas son iguales (sistema francés), con opción de empezar pagando solo intereses | Es lo normal en los bancos españoles. Otros sistemas se podrán añadir | Sí |
| 02/01/2027 | La comisión de apertura va entera a gasto, en la 626 | La norma de pasivos financieros de pymes permite llevar los gastos de la operación a resultados desde el principio | Sí |
| 02/01/2027 | Si se devuelve capital de más, las demás cuotas se calculan otra vez con las mismas fechas. Lo mismo al cambiar el interés | Es la opción de reducir cuota | Sí |
| 02/01/2027 | Una póliza de crédito usa la 5201, con cuenta propia y su límite | Definición de la 5201: crédito dispuesto | Sí |
| 02/01/2027 | Las etiquetas van en grupos y cada línea puede repartirse. En cada grupo usado los porcentajes suman 100, y lo comprueba también la base de datos | Apartado 7.8 | Sí |
| 02/01/2027 | Las etiquetas de texto libre que ya había pasan a un grupo «Etiquetas». Los asientos hechos antes no las llevan | Un asiento anterior no se reescribe. Se pueden poner a mano en el propio asiento | Sí |
| 02/01/2027 | Las etiquetas de un asiento se pueden cambiar siempre, también con el mes cerrado | No cambian ninguna cifra | Sí |
| 02/01/2027 | Los saldos iniciales se pegan desde Excel o se cargan en CSV, y quedan en una pantalla donde se corrigen antes de guardar. Solo hay unos por empresa y no puede haber asientos anteriores | Apartado 12.2. Leer el archivo .xlsx directamente llegará con las importaciones | Sí |
| 02/01/2027 | Si una cuenta de los saldos iniciales se llama igual que un contacto, el contacto se queda con esa cuenta | Así sus próximas facturas siguen en la misma | Sí |
| 02/01/2027 | Los saldos iniciales no cuentan como ingresos ni gastos del mes, pero sí en el balance | Vienen de otro programa | Sí |
| 02/01/2027 | El historial no enseña el cálculo de cada cuota, solo el cambio del préstamo | Un préstamo a 20 años serían 240 líneas | Sí |
| 02/01/2027 | El cierre se hace paso a paso: repaso, IVA de cada trimestre, amortización, existencias, deudas a corto plazo, impuesto de sociedades (o cuenta del titular en un autónomo) y cierre con apertura. Cada asiento se enseña antes de crearlo | Apartado 7.5 | Sí |
| 02/01/2027 | Para cerrar el año hay que haber pasado antes el IVA de sus cuatro trimestres | Si no, el IVA de un año se mezclaría con el del siguiente. Lo demás solo avisa | Sí |
| 02/01/2027 | Cerrar y abrir son tres asientos a la vez: gastos e ingresos a la 129, cierre y apertura. Solo se ven en Asientos; en el resumen, el mayor y los balances no cuentan | Si contaran, todo saldría a cero el 31 de diciembre | Sí |
| 02/01/2027 | Deshacer un paso o el cierre añade los asientos contrarios, no borra. Bloquear el ejercicio es cerrar sus doce meses: desde ahí el cierre no se deshace | Apartado 7.5 y numeración del diario sin huecos | Sí |
| 02/01/2027 | El programa no calcula los intereses devengados sin pagar ni los gastos pagados por adelantado. Lo dice en el repaso | Necesita datos que no tiene. Se escriben a mano | Sí |
| 02/01/2027 | Las retenciones sufridas por un autónomo (473) no se tocan al cerrar | No se ha encontrado en fuente oficial qué hacer con ellas. Lo decidirá su asesoría | Sí |
| 02/01/2027 | El impuesto de sociedades es una ayuda: se elige el tipo según las ventas del año, y se pueden escribir ajustes, pérdidas anteriores y deducciones. No es la declaración | La declaración es de la fase 5 | Sí |
| 02/01/2027 | Los textos de ejemplo de la memoria nunca se ponen solos, y «no hay nada de esto» solo se propone si las cuentas lo confirman. Lo que falta sale marcado en el PDF | Firma los textos quien los ha leído. Apartado 7.6 | Sí |
| 02/01/2027 | La propuesta de reparto del resultado va a la reserva legal que exige la ley, a compensar pérdidas de otros años y el resto a reservas. Se puede cambiar | Es la que no saca dinero de la empresa | Sí |
| 02/01/2027 | Un autónomo nuevo empieza en contabilidad simplificada, y lo puede cambiar al crear la empresa. Los que ya existían siguen en la completa | Apartado 7.1. Cambiar lo existente sin pedirlo sorprendería | Sí |
| 02/01/2027 | En la simplificada no hay pantallas de asientos, mayor, balances, plan ni cierre, pero por dentro los asientos se siguen haciendo | Así los libros y los balances salen de lo mismo, y se puede pasar a la completa sin perder nada | Sí |
| 02/01/2027 | El paso a la completa vale desde el 1 de enero del año en curso. Se propone un balance con lo que sabe el programa, con el IVA de otros años junto en una sola cuenta, y la persona lo corrige | Apartado 7.1: solo al inicio de un ejercicio y con balance de apertura. El IVA suelto contaría otra vez en el primer trimestre | Sí |
| 02/01/2027 | Los libros se ven también en la completa y en las sociedades: facturas emitidas, recibidas y bienes de inversión | Apartado 7.6 | Sí |
| 02/01/2027 | La compra de un bien sale en el libro de gastos, pero no cuenta como gasto: cuenta su amortización. Lo cobrado al vender un bien no cuenta como ingreso de la actividad | Artículos 3 y 4 de la Orden HAC/773/2019 | Sí |
| 02/01/2027 | Un ingreso sin factura, como una ayuda, se anota a mano en el libro (740 o 759) | No hay documento del que pueda salir | Sí |
| 02/01/2027 | La provisión de fondos se anota solo en su libro, sin asiento. En un suplido, a quién se pagó se escribe en la línea de la factura | No es ingreso. El programa no guarda aparte a quién se paga un suplido | Sí |
| 02/01/2027 | La cuota de autónomos tiene su propio tipo de gasto, en la 64200001 | Tiene casilla propia en el modelo 100. La cuenta no está comprobada en fuente oficial | Sí |
| 02/01/2027 | Hay dos empresas de ejemplo: una sociedad con datos desde enero del año pasado y un autónomo con retención en simplificada | Apartado 12.1. Hace falta un año entero para probar el cierre | Sí |
