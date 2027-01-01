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

**22 dic 2026, noche:** Narciso llevó los premios a la liga Top Users, por meses (apartado «Cierre mensual y premios», más abajo). Lo de este apartado, el premio por días con voto y una papeleta por cuenta, se queda en planteado.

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

## Liga de usuarios (idea de Narciso, 22 dic 2026, sin decidir)

Nada de esto está en el código. Narciso pidió opinión antes de cambiar nada.

**La idea.** Una tabla como la del concurso (`/parkineo/concurso`): las filas son las cuentas activas y las columnas son facetas puntuadas de 0 a 10 (fidelidad, votos, tiempo de escucha, temas escuchados y quizá temas compartidos). El total es la media. Cada usuario ve su puesto y sus puntos; las demás filas salen anónimas y con interrogantes. La fórmula no se explica.

**Qué datos hay hoy de cada faceta:**

| Faceta | ¿Se guarda? | Qué haría falta |
|---|---|---|
| Votos | Sí (`saved_chart_tracks`) | Nada. Con el tope de 5 al día |
| Temas escuchados | Sí (`track_play_events`, al arrancar el tema) | Nada. Completo solo desde el 21 dic: en la ventana, 6.207 de 11.538 escuchas eran sin cuenta |
| Fidelidad (días que entra) | No. Solo se sabe qué días votó o escuchó | Guardar una fila por cuenta y día |
| Tiempo de escucha | No | Que el reproductor lo mande. Toca `DeckAudioProvider` (camino de iPhone blindado) |
| Temas compartidos | No | Guardar el clic. No dice si el enlace llegó a alguien; medirlo pide cambiar las URL de compartir, que están prohibidas de tocar |

**Simulación con lo que ya hay** (22 dic, 91 cuentas activas en 30 días; fidelidad = días con voto o escucha sobre 30; votos con tope, 150 = 10; temas distintos, 150 = 10; total = media de las tres): Optimal Breaks (admin) 8,7; zarzote 6,3; Isaias 6,0; Deiv 4,7; Jt 4,5. Suprime, con 673 «+» y 6 temas escuchados, queda 10.º con 3,4. Rosario2019 28.ª, mariangeles 43.ª, alvaro alco 66.º. La media entre facetas hace sola lo que el tope: el volcado no gana. La mitad de las cuentas activas solo tiene un día de actividad; el 10 % de arriba, siete o más.

**Ajustes que propuso el agente:**

- **Tope diario en todas las columnas.** Una cuenta tiene 589 temas en 3 días y ningún voto: la cola sonando sola. Sin tope gana quien deja el reproductor puesto.
- **Escalas fijas, no relativas al resto.** Los puntos propios solo se mueven con lo que uno hace; el puesto, con lo que hacen los demás.
- **Tiempo y temas escuchados miden casi lo mismo.** Con las dos, escuchar pesa el doble.
- **Compartidos, fuera al principio.**
- **Sin las cuentas admin**, y al navegador solo va la fila propia y el número de filas.
- **Sustituye, no se suma:** la chapa Top X % y el objetivo del mes sobran si hay liga. Se quedan el contador de 20 y el aviso de caducidad.
- **Riesgo:** una columna de escucha empuja a dejar la cola sonando, y esas escuchas cuentan en el Top 100 y en los artículos.

### Más columnas y qué pide cada una (22 dic 2026, tarde)

Narciso: «vamos a intentar sacar más columnas y, si necesitamos recopilar más datos, pensar cómo modificar la base de datos». Sin decidir.

| Columna | Qué mide | Datos | Cuentas con dato en 30 días (de 92 sin admin) |
|---|---|---|---|
| Fidelidad | Días que entra, de 30 | **Tabla nueva.** Mientras, días con voto o escucha | 92 |
| Votos | «+» con tope de 5 al día | Ya están | 68 |
| Escucha | Temas distintos, tope de 20 al día | Ya están | 81 |
| Tiempo | Minutos escuchados | **Tabla nueva** y un observador en el reproductor | — |
| Exploración | Artistas distintos escuchados | Ya están (escuchas cruzadas con el catálogo) | 81 |
| Al día | Temas escuchados que salieron en los últimos 30 días | Ya están (`release_date`) | 49 |
| Criterio | Qué parte de sus «+» había escuchado antes (con 5 «+» o más) | Ya están | 17 |
| Comunidad | ★ a artistas, sellos y eventos | Ya están; poca señal | 22 |
| Compartir | Veces que comparte | **Tabla nueva**; solo mide el clic | — |

Fuera: los votos del concurso (tienen su regla) y las sesiones de `/mixes` (5 cuentas en 30 días).

**Simulación con siete columnas que ya tienen datos** (fidelidad, votos, escucha, exploración, al día, criterio, comunidad; escalas provisionales): Isaias 6,3; zarzote 5,9; Jt 4,9; una cuenta con un solo voto 3,7; Deiv 3,5. Suprime 20.º (1,8), mariangeles 29.ª, Rosario2019 42.ª, alvaro alco 44.º. Mediana 0,4; tres de cada cuatro cuentas no llegan a 1,3: las escalas hay que suavizarlas. Cuatro de las siete salen de las escuchas: la cuenta con la cola sonando sola y ningún voto queda 10.ª.

**Cambios de base de datos propuestos:**

1. `user_active_days (user_id, day)`, clave `(user_id, day)`. Una fila por cuenta y día que entra. La escribe `GET /api/vote-standing`, que ya se pide al cargar: sin petición nueva. Unas 100 filas al día.
2. `user_listen_days (user_id, day, seconds)`, clave `(user_id, day)`, y una función que suma segundos con tope por envío. El cliente acumula mientras suena un `<audio>` propio y manda el total cada minuto. Observador aparte, como `player-diag`: no toca `loadAndPlayPreviewAt` ni el camino de iPhone. YouTube y SoundCloud incrustados no cuentan tiempo al principio.
3. `share_events (id, user_id, kind, target, created_at)`, solo si Narciso quiere la columna.

Las tres con RLS sin policies (solo service role). No se toca `track_play_events`: alimenta el Top 100. Son datos de uso por cuenta: hay que nombrarlos en `/privacy`. El catálogo tiene 28.845 filas en `chart_featured_tracks`: la liga no lo puede leer entero en cada carga; se calcula cada cierto tiempo y se guarda, y la página lee su fila.

**Lo urgente es empezar a guardar:** cada día sin tabla es un día de fidelidad y de tiempo que no se recupera.

### Decidido el 22 dic 2026 (tarde) — recogida de datos en marcha

Narciso eligió las **7 columnas** y dio el sí para crear las tres tablas y empezar a guardar desde hoy, sin enseñar todavía la tabla:

- **Las 7 columnas:** **Fidelidad** (días que entra), **Votos** («+» con tope diario), **Escucha** (temas distintos), **Tiempo** (minutos escuchados), **Criterio** (vota lo que ha escuchado), **Al día** (novedades de los últimos 30 días) y **Compartir** (botón de compartir pulsado).
- **En el menú no se quita nada:** la chapa Top X % y el objetivo del mes se quedan; la liga va independiente.
- **Dónde vive:** en una página propia llamada **Top Users**. No entran las cuentas admin, los colaboradores ni los artistas con ficha reclamada.
- **Base de datos (migración `123_user_league_data.sql`, aplicada el 22 dic 2026):**
  - `user_active_days (user_id, day)` — se apunta al llamar a `GET /api/vote-standing` (y al sumar tiempo escuchado), con caché en memoria por lambda (`src/lib/user-league.ts`).
  - `user_listen_days (user_id, day, seconds)` + RPC `add_user_listen_seconds` (tope 120 s por envío y no más que el tiempo de reloj desde el envío anterior + 15 s) — oyente pasivo `watchListenTime` (`src/lib/track-play-log.ts`) conectado a los `<audio>` compartidos de preview y mixes MP3 en `src/lib/audio-unlock.ts` (sin tocar `DeckAudioProvider` ni el camino de iPhone). Manda cada 60 s y al ocultar/cerrar la página vía `POST /api/track-play`. YouTube y SoundCloud incrustados no suman tiempo.
  - `share_events (id, user_id, day, kind, target)` con clave única `(user_id, day, kind, target)` (repetir el mismo botón y enlace el mismo día no suma) — llamado desde `TrackShareButton.tsx` y `ShareButtons.tsx` vía `logShare` → `POST /api/track-play`.
  - Las tres tablas tienen RLS activado sin policies (solo `service_role`) y retención automática de 400 días por `pg_cron` (`user-league-retention`).
  - Nombrado en `/[lang]/privacy` (apartado 9, ES y EN).
- **Página Top Users implementada el 22 dic 2026 (`/[lang]/topusers`, `GET /api/top-users`, `src/components/TopUsersLeague.tsx`, `src/lib/user-league.ts`):**
  - Enlace en el desplegable «My Breaks» y en el menú de navegación (`nav.topusers`).
  - **Tabla:** Top **15** + fila propia abajo con su puesto real si la cuenta está fuera del Top 15 (o `—` si tiene 0 actividad). Arriba del todo, tarjeta resumen con sus 7 notas para que en móvil se lean sin scroll lateral.
  - **Quién no entra (22 dic 2026, noche):** las cuentas admin, los colaboradores (`profiles.role = collaborator`: Isaías, zarzote, Godino y Afghan Headspin) y los artistas con ficha reclamada (`artists.claimed_by`). El fichaje editorial y el familiar sí compiten. Esas cuentas pueden abrir la página; no tienen puesto ni fila propia.
  - **Privacidad:** una cuenta normal recibe `hall` (el registro de ganadores), `topSize`, `totalUsers`, `month`, `closesOn`, `daysLeft`, `isAdmin`, `seesLeagueData`, `excluded`, su objeto `me` y `rows` con el puesto y el nombre de cada fila del Top 15. Las notas de los demás no viajan: se pintan con `?`. La cuenta admin y la de colaborador no entran en el ranking y reciben en `rows`, además, las notas (nunca el id ni el correo).
  - **Nombres en la tabla (22 dic 2026, tarde; pedido de Narciso):** ya no sale todo el mundo como «Usuario anónimo». Sale el nombre de perfil (`display_name` y, si falta, `username`) de la cuenta que tiene activado `profiles.is_tracks_public`, el interruptor «Lista pública para Almas Gemelas y Top de la Comunidad» de Mi cuenta › Perfil › Privacidad. Con el interruptor apagado, o sin nombre, la fila sale como «Usuario anónimo #N» y el nombre no se manda al navegador. Un nombre con forma de correo tampoco se enseña. El texto del interruptor y la lista «Ten en cuenta» de la página lo dicen. La cuenta admin y la de colaborador ven todos los nombres, con la etiqueta «oculto» en las filas que los demás ven anónimas (el colaborador, desde el 27 dic 2026). Los nombres del Top 15 se guardan con el tablero (5 min): apagar el interruptor tarda como mucho eso en notarse. Ese día, de 241 perfiles, 1 tenía el interruptor apagado y 7 no tenían nombre. El interruptor nace encendido: casi nadie lo ha tocado.
  - **Colaboradores ven las notas (27 dic 2026, pedido de Narciso):** no compiten, pero en `/topusers` ven el nombre y las siete notas del Top 15 igual que el admin. Un artista con ficha reclamada que no sea colaborador sigue viendo interrogantes.
  - **Cierre mensual y premios (22 dic 2026, noche; sí de Narciso):**
    - La clasificación ya no es de los últimos 30 días. Es del **mes natural de Madrid**: se cierra el último día a medianoche y el día 1 todo el mundo empieza de cero. Los puntos se van sumando a lo largo del mes.
    - **Un ganador cada mes: el primer puesto** (dicho por Narciso el 22 dic 2026). El premio puede ser entradas, camisetas, un CD o un vinilo. Hay ganador los doce meses, como un empleado del mes. Primer mes: **diciembre de 2026, entero** (`LEAGUE_FIRST_MONTH`). Tiempo y Compartir solo tienen datos desde el 22, igual para todos.
    - **Qué se guarda (migración `124_user_league_months.sql`, aplicada el 22 dic 2026):** `user_league_results (month, user_id, rank, total, scores)` con la tabla final del mes, todas las cuentas, y `user_league_months (month, total_users, closed_at)` con la marca de mes cerrado. RLS sin policies, solo `service_role`. Sin borrado automático: es el registro de los premios. Nombrado en `/privacy`, apartado 9.
    - **Quién cierra:** nadie a mano. La primera petición a `GET /api/top-users` tras el cambio de mes calcula el mes que acaba y lo guarda (`closeMonthIfPending`, `src/lib/user-league.ts`). Primero las filas y al final la marca; si se corta, se repite entero. Un mes ya cerrado no se recalcula.
    - **«Resetear» no borra nada.** Las tablas de votos, escuchas, días y compartidos siguen como están. El mes nuevo lee solo sus días.
    - **En la página:** botón «Qué consigo con mis puntos» junto a «Cómo ganar puntos» y bloque `#premios` debajo de la tabla: se cierra cada mes (con la fecha y los días que quedan), un ganador cada mes (el primer puesto) con su premio, y el día 1 de cero.
    - **Registro «Ganador del mes» (22 dic 2026, noche; pedido de Narciso, «tipo la foto de la hamburguesería»):** arriba de la página, antes de la tabla, un marco por mes con el nombre de quien ganó. Desde el 1 ene 2027, el marco de un mes ya nombrado enseña también el total con el que ganó. Si ese mes tiene premio con foto (`LEAGUE_PRIZES.cover`), el cuadrado enseña el premio (diciembre: la carátula del CD de DJ Žaibas) en vez de la inicial; sin foto de premio, la del perfil o la inicial. Debajo, en este orden (1 ene 2027, pedido de Narciso): «Premio: …», el mes, la raya, y luego el nombre y el total. Botones de año: cada año enseña sus meses, desde `LEAGUE_FIRST_MONTH` hasta el mes en juego. En 2026 solo sale diciembre. El mes en juego dice «En juego»; un mes acabado sin ganador nombrado dice «Por anunciar».
    - **El ganador no se nombra solo.** Al cerrar el mes la web dice «Por anunciar». Antes de anunciarlo, Narciso y el agente miran la tabla cerrada (`node scripts/top-users-winner.mjs status YYYY-MM`: los 5 primeros con nombre, correo y notas) y `/administrator/trampas`. Casi siempre será el primero. Cuando Narciso lo dice: `node scripts/top-users-winner.mjs name YYYY-MM` (`--rank=N` si no es el primero; `--name="…"` si la cuenta tiene la lista pública apagada y autoriza un nombre; `--no-photo` para dejar la inicial). `unname YYYY-MM` lo devuelve a «Por anunciar». Guía: `run top-users-winner …`. La web lo enseña en 5 minutos como mucho.
    - **Qué se guarda del ganador (migración `125_user_league_winner.sql`, aplicada el 22 dic 2026):** en `user_league_months`, `winner_user_id`, `winner_name`, `winner_avatar_url` y `winner_named_at`. El nombre y la foto son una copia del día en que se nombra: si luego cambia su perfil, el marco no cambia. Con la lista pública apagada y sin `--name`, el marco dice «Ganador anónimo» y no lleva foto. Al navegador van el nombre, la foto y el total, nunca el id ni el correo. Nombrado en `/privacy`, apartado 9.
    - **Premio de diciembre de 2026 (dicho por Narciso el 22 dic 2026):** un CD que regala **DJ Žaibas** (`/artists/dj-zaibas`), que publicó el álbum *Virtual Ascent* el 18 dic (artículo `/blog/dj-zaibas-virtual-ascent`). Se anuncia arriba, pegado al registro «Ganador del mes»: recuadro amarillo con la carátula, «Premio de diciembre», «Un CD», «Regalo de DJ Žaibas» y enlaces al artículo y a la ficha. El marco del mes lleva «Premio: Un CD» y la tarjeta «Un ganador cada mes» de `#premios` lo repite. DJ Žaibas tiene la ficha reclamada, así que no compite.
    - **Premio de enero de 2027 (dicho por Narciso el 30 dic 2026):** una camiseta Corazón Andalú que regala **Ceceo**. Entra en `LEAGUE_PRIZES` con la clave `2027-01`. La foto es `/images/prizes/ceceo-camiseta-corazon-andalu-negra.webp`. Mientras diciembre está en juego, la camiseta sigue en `#proximos-premios` con la etiqueta «Premio de enero». En enero el recuadro del mes la enseña y esa tarjeta sale de próximos.
    - **Cómo se anuncia el premio de otro mes:** una línea en `LEAGUE_PRIZES` (`src/components/TopUsersLeague.tsx`), con la clave `YYYY-MM`. El recuadro sale mientras ese mes está en juego; el marco del mes conserva «Premio: …» después. Un mes sin línea no anuncia nada.
    - **Próximos premios, sin mes (27 dic 2026, pedido de Narciso):** debajo de `#premios`, el bloque `#proximos-premios` enseña el saco de premios posibles. Código: `LEAGUE_UPCOMING_PRIZES` en `TopUsersLeague.tsx`. **DJ Karpin:** una foto generada con él y con el ganador; él da permiso. El texto de la tarjeta dice que, con suerte, si un día se lo encuentra, podrá hacerse una foto de verdad. Debajo: «ES COÑA: haremos lo posible, tanto nosotros como Karpin, porque esa foto sea real lo antes posible!» Enlace a `/artists/dj-karpin`; la foto de la tarjeta es el retrato de la ficha, no un montaje. **Ceceo** (la marca; Narciso la llamó CCEO): una Camiseta Corazón Andalú Negra, [ficha en su tienda](https://www.ceceoco.com/tienda/camisetas/camiseta-corazon-andalu-negra/). Foto local `/images/prizes/ceceo-camiseta-corazon-andalu-negra.webp`, fondo blanco. Desde el 30 dic 2026 esa camiseta es el premio de enero; Karpin sigue sin mes.
    - **Falta que Narciso diga:** qué premio concreto toca de febrero en adelante, y cómo se avisa al ganador.
    - **Ganador de diciembre de 2026 (1 ene 2027, sí de Narciso):** Deiv, total 4,32. Lista pública, sin ficha reclamada y sin marca en trampas. Nombrado con `name 2026-12`.
    - **Antes de dar un premio:** mirar al ganador en `/administrator/trampas`. Criterio, Escucha y Al día suben con dar al play; Tiempo es la que lo frena.
    - Comprobado el 22 dic con datos reales: diciembre, 68 cuentas en liga; 1.º 2,73, 10.º 1,20, 15.º 0,79. Las notas son bajas porque el 10 pide el mes entero.
  - **Escalas secretas (0–10, 1 decimal; Total = media ponderada de las 7, 2 decimales; mes natural de Madrid; caché de 5 min en la lambda).** Desde el 27 dic 2026 el Total pesa **Votos 25 %, Fidelidad 20 %, Tiempo 15 %, Compartir 15 %, Escucha 10 %, Al día 10 %, Criterio 5 %** (`LEAGUE_WEIGHTS` en `src/lib/user-league.ts`). Hasta ese día era la media simple. La página enseña esos porcentajes; las escalas y los topes de cada columna siguen secretos. Las cifras de abajo son para un mes de 30 días; lo que hay que juntar para el 10 se ajusta a los días del mes (28 a 31). En Criterio, la escucha previa se busca hasta 30 días antes del mes. En Al día, la escucha cuenta si el tema llevaba 30 días o menos en la calle ese día:
    1. **Fidelidad:** días activos distintos (unión de `user_active_days` + días con voto + días con escucha) sobre 30 → 30 días = 10.
    2. **Votos:** «+» con tope de 5/día → 100 con tope = 10.
    3. **Escucha:** temas distintos escuchados con tope de 15/día → 150 con tope = 10.
    4. **Tiempo:** minutos escuchados en `user_listen_days` con tope de 60 min/día → 600 min = 10.
    5. **Criterio:** proporción de «+» con escucha previa (mirando hasta 60 días atrás, `play <= save + 5 s`) ponderada por `min(1, votos / 10)` → 10+ votos todos escuchados = 10.
    6. **Al día:** novedades distintas escuchadas (`chart_featured_tracks.release_date` de los últimos 30 días) con tope de 10/día → 60 con tope = 10.
    7. **Compartir:** filas en `share_events` con tope de 2/día → 15 con tope = 10.
  - El botón «i» de cada columna dice qué mide y cuánto pesa en el Total, sin la fórmula exacta ni los topes. La chapa Top X % y el objetivo del mes se quedan en «My Breaks».
  - **Bloque «Cómo ganar puntos» (22 dic 2026, noche; pedido de Narciso):** debajo de la tabla y antes del pie, con el título «¿No estás en la lista o quieres subir puestos?» (`#como-subir`, enlazado desde la cabecera). Ocho tarjetas: las siete columnas, cada una con «Qué mide», «Cómo sumar» y su peso, y el Total con la ponderación. Debajo, «Ten en cuenta»: hace falta sesión, hay tope diario, cuenta solo el mes en curso, la tabla se recalcula cada pocos minutos y Tiempo y Compartir empezaron a contarse el 22 dic. Los textos están en `FACETS` (`tipEs` / `tipEn`, `weight`) y `LEAGUE_NOTES` de `TopUsersLeague.tsx`. Dicen que hay tope diario, no cuánto es, y no dan la fórmula de cada columna. El peso del Total sí se publica (27 dic 2026). La nota de Tiempo y Compartir solo sale mientras el mes en juego es diciembre de 2026 (`onlyMonth`).
  - **Tamaño de la lista:** se queda en 15. El 22 dic, ya sin colaboradores ni reclamados, las 75 cuentas en liga tenían media por encima de cero (10.º 1,53; 15.º 0,64). Los ceros que se ven son de Tiempo y Compartir, que empezaron ese día. Narciso quiere que no salga nadie a cero: cuando esas dos columnas lleven unos días, se vuelve a mirar si la lista se queda en 15 o baja a 10.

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
- **Privacidad:** nunca enseñar a un usuario las notas o los votos de otro. El nombre solo sale en Top Users, en el Top 15, y solo si esa cuenta tiene `profiles.is_tracks_public` activado. La web pública de listas de usuarios depende del mismo interruptor.
- **Coste:** el reparto lee todos los «+» de la ventana. Mantener la lectura por cursor y la caché; no recalcular en cada carga de página.
- No mezclar con el concurso de productores (`/parkineo/concurso`): allí los votos son notas de 0,5 a 5 y tienen su propia regla (`.cursor/rules/parkineo.mdc`).

## Cómo trabajar en este repo

- Responder en español. Modificar archivos existentes antes de crear nuevos.
- **No** arrancar `npm run dev` ni probar en `localhost`. **No** lanzar `npm run build`.
- Antes de subir: `npx tsc --noEmit` y `npx eslint` de los archivos tocados.
- Commit y push directo a `main`. Antes del push: «Si pide permiso, es **optimalbreaks**». Narciso lo prueba en la web desplegada.
- Base de datos: el agente la lee con `.env.local` (`node --env-file=.env.local`, `NODE_TLS_REJECT_UNAUTHORIZED=0`). Nunca pasar SQL a Narciso ni repetir la clave de servicio.
- Si cambias algo, actualiza este documento, `docs/USER_ENGAGEMENT.md` (*Vote counter and tier*), los dos README y la regla `.cursor/rules/top100-auto-voto-artistas.mdc`.
