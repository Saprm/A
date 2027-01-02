# Cuadra (nombre provisional)

Programa web de gestión y contabilidad para empresas españolas. Todo lo decidido está en `docs/ESPECIFICACION.md`: **léelo entero antes de escribir código**.

**Fase actual: 4 (contabilidad completa), construida entera; falta que el usuario la pruebe. Ver `docs/PROGRESO.md`.** La 3 la dio por buena el usuario el 02/01/2027. Los bocetos de la 4 ya están elegidos (`docs/DECISIONES.md`, 02/01/2027): no vuelvas a preguntarlos. No empieces la 5 hasta que pruebe la 4 y diga que está bien. De la 0 falta instalar en sufian-HP.

## Reglas cortas

- El usuario no sabe programar: español, sin jerga, un solo paso cada vez, sin pedirle que lea código ni que elija opciones técnicas.
- Pregunta solo si afecta a dinero, impuestos o datos, o si la especificación lo pide. Lo demás se decide y se apunta en `docs/DECISIONES.md`.
- Nada de pago sin su aprobación con el importe delante.
- No inventes normativa: fuente oficial, enlace y fecha en `docs/NORMATIVA.md`.
- Copia de la base de datos antes de cambiar su estructura (`npm run bd:migrar` ya la hace).
- No muestres nada de fases futuras ni botones que no hagan nada.
- No digas que algo funciona sin haberlo ejecutado.

## Cómo está hecho

- `src/modulos/<modulo>/servicio.ts` es la única vía para cambiar datos. Web, tareas, IA y MCP pasan por ahí.
- Toda consulta de negocio va dentro de `conEmpresa(contexto, tx => ...)` o `conUsuario(...)`: fijan la persona y la empresa para la seguridad por filas de PostgreSQL.
- En gastos, un empleado o comercial solo accede a los suyos: usa `conGastos` en los servicios y `exigirGastos` en las pantallas, no `conPermiso`.
- El programa se conecta como `cuadra_app`, que no puede saltarse esa seguridad. `cuadra_dueno` solo se usa para migraciones y copias.
- Cada tabla de negocio nueva necesita: `empresa_id`, política de filas y disparador de historial (salvo las que solo admiten añadir, como asientos y apuntes). Copia el patrón de `src/db/migraciones/0003_ventas_seguridad.sql`. Una prueba falla si se olvida.
- Dinero: `bigint` en céntimos y `decimal.js`. Nunca `number`.
- Textos en `src/textos/es.json`. Al usuario se le dice «ticket», nunca «tique». Nombre, logo y color en `src/config/marca.ts`.

## Comandos

| Comando | Para qué |
|---|---|
| `npm run dev` / `npm run build` / `npm start` | Desarrollo, compilar y arrancar |
| `npm run bd:preparar` | Crear usuarios y base de datos (instalación) |
| `npm run bd:migrar` | Copia previa y cambios de estructura |
| `npm run copia` | Copia cifrada ahora |
| `npm run restaurar -- <archivo>` | Restaurar una copia |
| `npm run actualizar` | Copia, actualiza, migra, comprueba y vuelve atrás si falla |
| `npm run usuario:clave -- <email>` | Contraseña nueva para quien la haya olvidado |
| `npm run tipos` / `npm run lint` / `npm test` / `npm run e2e` | Comprobaciones |

Instalación en Windows: `docs/INSTALACION.md`. Diseño elegido: C, «Amplia», pero compacto: al usuario no le gusta lo grande.

Mantén al día: `docs/PROGRESO.md`, `docs/DECISIONES.md`, `docs/NORMATIVA.md` y `docs/MANUAL.md`.
