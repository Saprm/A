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
