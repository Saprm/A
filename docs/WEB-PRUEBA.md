# Versión de prueba en internet (para Claude Code)

Provisional, mientras el usuario está fuera. Solo datos inventados. El destino definitivo es sufian-HP.

- Dirección: https://cuadra-prueba-orfh.onrender.com (publicada el 31/12/2026).
- Se crea desde https://render.com/deploy?repo=https://github.com/saprm/a con `render.yaml`. Los dos servicios son del plan gratuito. El 31/12/2026 el usuario conectó Render con su GitHub y dejó Auto-Deploy en On Commit, para que cada push se publique solo. Si fallara: Manual Deploy, Deploy latest commit. `/api/salud` dice qué versión hay publicada.
- `scripts/arrancar-web.ts` crea los usuarios de la base de datos, aplica los cambios de estructura y arranca. `CUADRA_DEMOSTRACION=1` activa la invitación, los dos pasos obligatorios y el aviso, y quita las copias.
- La invitación para crear el primer usuario no está en el repositorio, solo su huella SHA-256. Para cambiarla, genera otra y pon su huella en `render.yaml`.
- Límites del plan gratuito (https://render.com/docs/free, consultado el 29/12/2026): se duerme tras 15 minutos sin uso y tarda alrededor de un minuto en despertar; la base de datos caduca a los 30 días y se borra 14 días después.
- Al instalar en sufian-HP, hay que borrar esta versión.
