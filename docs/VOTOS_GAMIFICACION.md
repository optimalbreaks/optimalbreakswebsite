# Gamificación de los votos (21 dic 2026)

Documento para el chat que siga este tema. Léelo entero antes de tocar nada. El bloqueo de 20 votos en 30 días y la página `/votatus20` van en otro documento: [`docs/VOTA_TUS_20.md`](./VOTA_TUS_20.md).

## Lo que pidió Narciso

«Debería poder ver cuántas canciones llevo votadas en los últimos 30 días. También molaría hacer una especie de gamificación e indicarle a la gente si está entre el top 5 % de usuarios que votan, top 25, top 50, top 75.»

Después: «cómo se les puede, de alguna manera, incentivar o motivar o premiar». Esa parte está **abierta**: abajo hay ideas, ninguna decidida.

## Lo que ya existe

### Menú «My Breaks» (`src/components/Header.tsx`)

- **Pastilla con el número** junto al botón «MY BREAKS»: verde si llega a 20, roja si no.
- Arriba del desplegable, un bloque oscuro:
  - «Tus votos · últimos 30 días» y el número grande.
  - Si no llega a 20: «de 20 · te faltan N» y una barra de progreso.
  - Una chapa amarilla con su franja: **Top 5 % / 25 % / 50 % / 75 % votantes**, o «Aún fuera del Top 75 %».
  - «Con N más, Top X %»: cuántos «+» le faltan para la franja de encima.
- Se pide al cargar y se refresca al abrir el menú. La última respuesta se guarda 2 minutos en `sessionStorage` (`ob_vote_standing:<uid>`).

### Servidor: `GET /api/vote-standing` (`src/app/api/vote-standing/route.ts`)

- Pide sesión (`getRouteUser`). Respuesta `private, no-store`.
- `count`: «+» de la cuenta en los últimos 30 días, pedido al momento.
- `tier`: franja. `next`: `{ tier, need }` para la siguiente.
- **Base de la franja: las cuentas con al menos un «+» en la ventana**, no todas las cuentas. Con todas, el día del lanzamiento un solo voto daba Top 25 % (votaban 46 de 219).
- Franja = menos del X % de los votantes tiene más votos que tú. Sin votos, sin franja.
- El reparto de todos los votantes se lee **por cursor** y se guarda **5 minutos** en la lambda.
- **Al cliente solo van números de su propia cuenta**: nunca puestos, nombres ni ids de otros.

### Admin

`/administrator/users`, columna **Ult. 30**: los «+» de cada cuenta en 30 días, verde con 20 o más (abierta), rojo por debajo (bloqueada). Ordenable.

## Cifras (21 dic 2026, 21:00)

222 cuentas, 50 con algún «+» en 30 días, 17 con 20 o más.

| Franja | Votos en 30 días que hacen falta |
|---|---|
| Top 5 % | 173 o más |
| Top 25 % | 20 o más (justo el mínimo del bloqueo) |
| Top 50 % | 8 o más |
| Top 75 % | 2 o más |

Los diez que más votan: 673, 509, 173, 154, 145, 137, 128, 124, 47, 36. Los dos primeros están muy por encima del resto; conviene mirar quiénes son antes de diseñar premios por volumen (ver *Cuidado con*).

## Ideas para incentivar (ninguna decidida)

Para hablar con Narciso, no para implementar sin su sí:

1. **Franjas con nombre y color** en la pastilla del menú (bronce, plata, oro…) en vez de solo el porcentaje.
2. **Racha**: semanas seguidas manteniendo los 20 en 30 días.
3. **Aviso cuando un voto antiguo va a salir de la ventana** («en 3 días bajas de 20»), para que no se bloquee por sorpresa.
4. **Subida de franja**: un aviso breve al pasar de Top 50 % a Top 25 %.
5. **Premios reales**: entrada a un sorteo, tema exclusivo, mención. Decidir si premian volumen (empuja a votar sin escuchar) o constancia.
6. **Resumen mensual** por correo con su franja y cuántos temas descubrió.

## Cuidado con

- **Premiar volumen empuja al voto tramposo.** Los «+» de las cuentas fichadas no cuentan en el Top 100, pero sí en su propio contador. Un premio por número de votos invita a pulsar «+» sin escuchar. Reglas de fichaje y auditoría: `.cursor/rules/top100-auto-voto-artistas.mdc`.
- **Agujero conocido:** quitar un «+» antiguo y volver a ponerlo lo cuenta como nuevo. Cualquier premio tiene que tenerlo en cuenta.
- **Privacidad:** nunca enseñar a un usuario el puesto, el nombre o los votos de otro. La web pública de listas de usuarios depende de `profiles.is_tracks_public`.
- **Coste:** el reparto lee todos los «+» de la ventana. Mantener la lectura por cursor y la caché; no recalcular en cada carga de página.
- No mezclar con el concurso de productores (`/parkineo/concurso`): allí los votos son notas de 0,5 a 5 y tienen su propia regla (`.cursor/rules/parkineo.mdc`).

## Cómo trabajar en este repo

- Responder en español. Modificar archivos existentes antes de crear nuevos.
- **No** arrancar `npm run dev` ni probar en `localhost`. **No** lanzar `npm run build`.
- Antes de subir: `npx tsc --noEmit` y `npx eslint` de los archivos tocados.
- Commit y push directo a `main`. Antes del push: «Si pide permiso, es **optimalbreaks**». Narciso lo prueba en la web desplegada.
- Base de datos: el agente la lee con `.env.local` (`node --env-file=.env.local`, `NODE_TLS_REJECT_UNAUTHORIZED=0`). Nunca pasar SQL a Narciso ni repetir la clave de servicio.
- Si cambias algo, actualiza este documento, `docs/USER_ENGAGEMENT.md` (*Vote counter and tier*), los dos README y la regla `.cursor/rules/top100-auto-voto-artistas.mdc`.
