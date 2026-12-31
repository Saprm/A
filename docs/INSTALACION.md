# Instalación en Windows (para Claude Code)

PC elegido por el usuario: **sufian-HP**.

1. Hace falta Git y una copia del repositorio en una carpeta del usuario, por ejemplo `C:\Users\<usuario>\Cuadra`.
2. `powershell -ExecutionPolicy Bypass -File windows\instalar.ps1`. Pide permiso de administrador una vez: el usuario debe pulsar **Sí**. Instala Node.js y PostgreSQL con winget, crea la base de datos, compila, registra la tarea de arranque y pone los accesos directos.
3. El resultado queda en `C:\ProgramData\Cuadra\instalacion.log` y los mensajes del programa en `C:\ProgramData\Cuadra\registro\programa.log`.

## Comprobar en el PC antes de dar la fase por terminada

- Reiniciar y ver que `http://localhost:3000/api/salud` responde sin iniciar sesión en nada más.
- `npm run copia` y `npm run restaurar -- <archivo>` con los datos de prueba.
- `npm run actualizar` (debe decir que ya está al día) y parar y arrancar la tarea sin permiso de administrador.
- El icono **Estado de Cuadra**, con el programa en marcha y parado.

## Restaurar

`npm run restaurar -- "C:\ProgramData\Cuadra\copias\<archivo>.cuadra"`. En otro PC, instala primero y pon la clave de recuperación en la variable `CUADRA_CLAVE`. Se restaura en una base de datos aparte, se compara el número de filas y solo entonces se cambia. La anterior queda como `cuadra_anterior_<fecha>`.

## Pruebas

`npm test` y `npm run e2e` necesitan `PG_ADMIN_URL` (administrador de PostgreSQL). Usan bases de datos propias, `cuadra_pruebas` y `cuadra_recorridos`, y nunca la del programa. `npm run e2e` necesita `npm run build` antes; `CHROMIUM` indica otro navegador si hace falta. Con `PARTE=1`, `PARTE=2`… se reparten a la vez, cada parte en su base de datos: `PARTE=2 npx vitest run integracion/ventas`.

`npm run e2e:web` prueba la versión de internet. Necesita `PG_WEB_URL`, un PostgreSQL aparte y vacío: cambia las claves de sus usuarios y se niega a usar uno donde esté el programa.
