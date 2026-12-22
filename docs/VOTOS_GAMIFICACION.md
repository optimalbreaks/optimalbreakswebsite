# Gamificación de los votos (21 dic 2026)

Documento para el chat que siga este tema. Léelo entero antes de tocar nada. El bloqueo de 20 votos en 30 días y la página `/votatus20` van en otro documento: [`docs/VOTA_TUS_20.md`](./VOTA_TUS_20.md).

## Lo que pidió Narciso

«Debería poder ver cuántas canciones llevo votadas en los últimos 30 días. También molaría hacer una especie de gamificación e indicarle a la gente si está entre el top 5 % de usuarios que votan, top 25, top 50, top 75.»

Después: «cómo se les puede, de alguna manera, incentivar o motivar o premiar». Esa parte está **abierta**: abajo hay ideas, ninguna decidida.

## Lo que ya existe

### Menú «My Breaks» (`src/components/Header.tsx`)

- **Pastilla con el número** junto al botón «MY BREAKS»: verde si llega a 20, roja si no, **amarilla si llega pero baja de 20 en 7 días o menos**. En móvil no hay pastilla: en esa última semana el avatar lleva un «!» amarillo abajo a la derecha.
- Arriba del desplegable, un bloque oscuro:
  - «Tus votos · últimos 30 días» y el número grande (todos los «+», sin tope). Desde el 22 dic 2026, en una cuenta con ficha reclamada ese número no cuenta los «+» a temas que la acreditan, igual que el bloqueo, y debajo sale «Además, N a temas tuyos: no cuentan para los 20». El aviso de caducidad sigue a ese número. La franja y el objetivo del mes no cambian. Detalle: `docs/VOTA_TUS_20.md`.
  - Si no llega a 20: «de 20 · te faltan N» y una barra de progreso.
  - **Aviso de caducidad**, solo la última semana: «Si no votas, en N días bajas de 20» (o «en menos de 24 h»).
  - Una chapa amarilla con su franja: **Top 5 % / 25 % / 50 % / 75 % votantes**, o «Aún fuera del Top 75 %».
  - «Te faltan N para el Top X %»: puntos de franja que le faltan para la de encima.
  - «Para la franja cuentan 5 votos al día · hoy te quedan K» (o «los de hoy ya están, vuelve mañana»).
  - **Objetivo del mes** (21 dic 2026, noche): seis casillas y «N de 6 días con voto». Son los días distintos del mes natural en que la cuenta puso algún «+». Con 6 o más: «Objetivo del mes cumplido · N días con voto». Si hoy no ha votado y aún no lo ha cumplido: «Hoy aún no has votado: un voto ya cuenta el día». **No promete ningún premio**: el texto no lo nombra.
- Se pide al cargar y se refresca al abrir el menú. La última respuesta se guarda 2 minutos en `sessionStorage` (`ob_vote_standing:<uid>`).

### Servidor: `GET /api/vote-standing` (`src/app/api/vote-standing/route.ts`)

- Pide sesión (`getRouteUser`). Respuesta `private, no-store`.
- `count`: «+» de la cuenta en los últimos 30 días, pedido al momento. Es lo que mira el bloqueo.
- **La franja va con tope diario (21 dic 2026, por la noche).** `score` = los «+» de la ventana contando como mucho `cap` (**5**, `DAILY_CAP`) por día de Madrid. `todayLeft` = los que aún caben hoy. Un volcado de 350 en una tarde vale 5, y quitar y volver a poner «+» antiguos tampoco sube. El motivo está en *Lectura de los datos*.
- `tier`: franja según `score`. `next`: `{ tier, need }` para la siguiente, en puntos de franja.
- `dropInHours`: horas hasta que el 20.º «+» más reciente cumple 30 días (la misma hora que guarda `useSavesGate`). `null` si no llega a 20.
- `monthDays` y `monthGoal` (**6**, `MONTH_GOAL_DAYS`): días distintos de Madrid con algún «+» en el mes natural. Un día cuenta con un solo «+». Sale de los «+» que la cuenta tiene ahora: quitar el único «+» de un día quita el día. La lectura propia arranca en el día 1 del mes si cae antes que la ventana (día 31).
- **Base de la franja: las cuentas con al menos un «+» en la ventana**, no todas las cuentas. Con todas, el día del lanzamiento un solo voto daba Top 25 % (votaban 46 de 219).
- **Las cuentas admin no entran en la base.** La de la casa fijaba el umbral del Top 5 %. Un admin sí ve su franja frente a los demás.
- Franja = menos del X % de los votantes tiene más puntos que tú. Sin votos, sin franja.
- El reparto de todos los votantes se lee **por cursor** y se guarda **5 minutos** en la lambda.
- **Al cliente solo van números de su propia cuenta**: nunca puestos, nombres ni ids de otros.
- **Prohibido** volver a la franja por «+» sin tope o premiar el número de «+».

### Admin

`/administrator/users`, columna **Ult. 30**: los «+» de cada cuenta en 30 días, verde con 20 o más (abierta), rojo por debajo (bloqueada). Ordenable.

## Cifras (21 dic 2026, 21:00)

222 cuentas, 50 con algún «+» en 30 días, 17 con 20 o más.

| Franja | «+» sin tope (hasta las 21:00) | Puntos con tope de 5 al día y sin admins (desde esa noche) |
|---|---|---|
| Top 5 % | 173 o más | 42 o más |
| Top 25 % | 20 o más | 7 o más |
| Top 50 % | 8 o más | 5 o más (un día de voto) |
| Top 75 % | 2 o más | 2 o más |

Con el tope, 48 cuentas en la base: 3 en el Top 5 %, 9 en el Top 25 %, 17 en el Top 50 %, 9 en el Top 75 % y 10 fuera (un solo «+»). Quien se abrió con 20 «+» de una sentada tiene 5 puntos: Top 50 %, y le faltan 2 para el Top 25 %.

Los diez que más votan, sin tope: 673, 509, 173, 154, 145, 137, 128, 124, 47, 36. Quiénes son: *Lectura de los datos*.

## Lectura de los datos (21 dic 2026, 21:00)

Solo lectura, con `.env.local`. 2.454 «+» de 50 cuentas en la ventana. «Escuchado» = esa cuenta puso a sonar ese tema en la web (`track_play_events`) en los 60 días anteriores al «+». Quien conoce el tema de fuera sale como no escuchado. El cruce funciona: la cuenta de la casa da 171 de 173.

- **El contador mide clics, no escuchas.** 441 de 2.454 «+» (18 %) tienen escucha previa. 29 de las 50 cuentas no pusieron a sonar ninguno de los temas que votaron.
- **Cuatro cuentas suman 1.464 «+» (60 % de la ventana) con 9 escuchados:** Suprime 673 (232 en un día, 98 en 10 minutos), Rosario2019 509 (351 en un día, 159 en 10 minutos), mariangeles 154 y alvaro alco 128 (los 128 en 10 minutos). Un segundo de mediana entre voto y voto. Ninguna tiene marca editorial (a Suprime se le quitó la de familiar el 26 nov). Es un dato para el diseño, no un fichaje: eso lo decide Narciso con la auditoría de la regla.
- **El Top 5 % de hoy son tres cuentas:** esas dos primeras y la de la casa (admin, 173), que además fija el umbral.
- **Quien escucha antes de votar:** Optimal Breaks 171/173, zarzote 108/137, PabloCP 26/36, Jt 21/24, Godino 16/20, Isaias 44/145.
- **Constancia:** 21 de 50 votaron en más de un día; 11 en cuatro días o más.
- **Caducidad:** de las 17 cuentas abiertas, 3 bajan de 20 en menos de 7 días (Dj Guanxe 1,4; Jt 5; PabloCP 5,9) y 6 en menos de 14.
- **Día del bloqueo:** 200 «+» en 24 h. Cuatro de las cinco cuentas que se abrieron ese día lo hicieron con 19 o 20 «+» seguidos, sin escuchar ninguno. Es asunto de `docs/VOTA_TUS_20.md`; aquí solo se anota.

Umbrales de franja según cómo se cuente (misma base de 50 votantes):

| Cómo se cuenta | Top 5 % | Top 25 % | Top 50 % | Top 75 % |
|---|---|---|---|---|
| «+» tal cual (lo que hay) | 173 | 20 | 8 | 2 |
| Como mucho 5 «+» por día | 55 | 7 | 5 | 2 |
| Como mucho 10 «+» por día | 90 | 11 | 8 | 2 |
| Días con algún «+» | 13 | 2 | 1 | 1 |
| Solo «+» con escucha previa (21 cuentas) | 108 | 21 | 3 | 1 |

Con tope de 5 al día, Rosario2019 pasa de 509 a 22 y alvaro alco de 128 a 5; Suprime se queda en 64 porque vota 15 días distintos. Contar solo lo escuchado ordena mejor, pero empuja a dar al play un segundo para que cuente, y las escuchas alimentan el Top 100 y los artículos: el incentivo tramposo se mudaría a esa tabla.

### Lo que salió de la lectura

1. **Franja con tope diario y sin admins en la base. Hecho** (sí de Narciso, 21 dic 2026).
2. **Aviso de caducidad. Hecho** (mismo sí).
3. **Objetivo del mes: 6 días con voto. Hecho** (21 dic 2026, noche). Narciso: «lo del regalo o premios lo vemos más adelante; implementa lo demás». Es la mecánica de constancia, sin premio.
4. **Premio por constancia, con una sola papeleta por cuenta. Planteado, sin decidir** (abajo).

## Premio por constancia (planteado el 21 dic 2026, sin decidir)

El premio no está en el código y el menú no lo anuncia. Lo único hecho es el objetivo del mes (contador de días con voto, arriba). El 21 dic, con diez días de diciembre por delante, habían votado en el mes 42 cuentas: tres sin contar las admin ya llevaban 6 días o más (13, 12 y 7) y cinco llevaban 4 o 5.

- **Qué se premia:** haber votado en **N días distintos del mes natural** (hora de Madrid). No el número de «+». Un día cuenta con un solo «+».
- **N: 6**, el del objetivo del mes. En la ventana del 21 dic llegaban a 6 días seis cuentas sin contar las admin (15, 13, 13, 7, 6 y 6). Con 8 solo llegaban tres.
- **Una papeleta por cuenta.** Votar más días o más temas no da más papeletas.
- **Dos formas**, a elegir:
  - *Sorteo:* un premio al mes entre quienes cumplen. Pide bases publicadas y mirar la fiscalidad del sorteo.
  - *Regalo para todos los que cumplen:* sin azar. Encaja con el flujo del regalo de Woter (`/api/gifts`), cambiando las capturas de Instagram por «votaste N días este mes». Solo con un artista que autorice la descarga (regla `audio-completo-exclusivas`).
- **Quién no entra:** las cuentas admin. Colaboradores y cuentas fichadas o reclamadas: lo decide Narciso.
- **En el menú:** ya está el objetivo del mes. Cuando haya premio, ahí se dice qué da cumplirlo.
- **Cierre del mes:** el contador se calcula al momento. Para un premio hace falta una foto de quién cumplió al acabar el mes (hoy no se guarda).
- **Riesgos:**
  - Varias cuentas de una misma persona. Cada una tiene que pasar el bloqueo de 20, y esos «+» ensucian el Top 100. Cuanto más vale el premio, más compensa. El ganador se revisa a mano (`/administrator/trampas`) antes de anunciarlo.
  - Quitar y volver a poner un «+» cada día da el día sin aportar nada. No sube el tema, pero cuenta. Cerrarlo pide guardar los «+» quitados (tabla nueva).
  - Publicar el nombre del ganador solo con su permiso, y decirlo en `/privacy`.
- **Falta que Narciso diga:** el premio, sorteo o regalo para todos, y si entran colaboradores y fichados. Lo dejó para más adelante el 21 dic 2026.

## Ideas para incentivar (ninguna decidida)

Para hablar con Narciso, no para implementar sin su sí. El aviso de caducidad ya está hecho; el premio tiene su apartado arriba.

1. **Franjas con nombre y color** en la pastilla del menú (bronce, plata, oro…) en vez de solo el porcentaje.
2. **Racha**: semanas seguidas manteniendo los 20 en 30 días. El 21 dic solo 11 cuentas habían votado cuatro días o más.
3. **Subida de franja**: un aviso breve al pasar de Top 50 % a Top 25 %.
4. **Resumen mensual** por correo con su franja y cuántos temas descubrió.

Descartado tras la lectura: contar para la franja solo los «+» con escucha previa. Empuja a dar al play un segundo y ensucia las escuchas.

## Cuidado con

- **Premiar volumen empuja al voto tramposo.** Los «+» de las cuentas fichadas no cuentan en el Top 100, pero sí en su propio contador. Un premio por número de votos invita a pulsar «+» sin escuchar. Reglas de fichaje y auditoría: `.cursor/rules/top100-auto-voto-artistas.mdc`.
- **Agujero conocido:** quitar un «+» antiguo y volver a ponerlo lo cuenta como nuevo. En la franja ya vale como mucho 5 al día; en el contador y en el bloqueo sigue contando entero. Cualquier premio tiene que tenerlo en cuenta.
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
