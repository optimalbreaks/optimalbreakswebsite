# Vota tus 20 — bloqueo por votos (21 dic 2026)

Documento para el chat que siga este tema. Léelo entero antes de tocar nada. La gamificación (contador y franjas en el menú «My Breaks») va en otro documento: [`docs/VOTOS_GAMIFICACION.md`](./VOTOS_GAMIFICACION.md).

## La idea, en palabras de Narciso

«La aplicación es gratis. Solo te pedimos los votos y, si no votas, no participas, pues no la puedes utilizar.» Y: «Siempre tiene que haber 20 temas votados en los últimos 30 días.» Cuando se midió el impacto y salió que se bloqueaban 38 cuentas, dijo: «No pasa nada que se bloqueen, y cuando entren, pues tienen que ponerse al día de votos.»

## La regla

- Una cuenta con sesión tiene la web **abierta** mientras tenga **20 o más «+»** (`saved_chart_tracks`) con `created_at` en los **últimos 30 días**.
- Ventana **móvil**: si baja de 20 porque los votos antiguos salen de los 30 días, se vuelve a bloquear y tiene que ponerse al día.
- **Sin exentos**: admin, jurado, concursantes y colaboradores pasan por lo mismo.
- **Los votos a uno mismo no cuentan (22 dic 2026).** Si la cuenta tiene una **ficha reclamada** (`artists.claimed_by`), el «+» a un tema que la acredita (artista, colaboración o remix) se guarda en Mis Tracks, pero no suma para los 20. Ese día Afghan Headspin se buscó en la urna y se votó 19 veces para abrir la web. Narciso: «Canciones donde él aparezca no cuentan ni para los 20 tampoco». **Solo el claim**: al fichado por el editor y al familiar sí le cuentan, porque el contador le enseñaría una marca que no conoce («vas a ver que lo hemos fichado sin haber reclamado»).
- **Sin sesión**: la web se navega, pero ni ▶ ni «+». Cada play abre el aviso «Entra para escuchar» (`GuestPlayNotice`), con «Registrarme / Entrar» y vuelta a la misma página. Detalle en la regla `reproductor-exclusion-audio` › *Sin sesión no suena nada*.
- Voto del concurso (`/api/parkineo/tracks`): la misma regla, `403 saves_required`. Las notas ya dadas se quedan y cuentan.

## Qué ve la cuenta bloqueada

1. **Bienvenida**, la primera vez en ese dispositivo (`ob_saves_gate_welcome:<uid>`): «Hola, …», funcionalidad limitada, elige 20.
2. Puede pasear por la web con el menú de arriba, pero **toda página sale sombreada** con un banner central («Vota tus 20 canciones», «Llevas N; te quedan M») que lleva a **`/[lang]/votatus20`**. No se redirige a la fuerza.
3. Abiertas sin sombrear: `/votatus20`, login, reset, auth y las páginas legales (`savesGateAllowsPath`).
4. En `/votatus20`: barra fija bajo el menú con el contador («5 votadas · te quedan 15») y 20 casillas. El pie va apagado.
5. **Al llegar a 20**: celebración con confeti y botones para seguir adonde iba, ir al concurso, a almas gemelas o al Top histórico. La web queda abierta mientras mantenga los 20 en 30 días.
6. **Cuenta con ficha reclamada:** sus temas salen en la urna y puede guardarlos, pero el contador no sube. La barra y el banner dicen «Tus propios temas no cuentan para los 20» y, si ya tiene alguno, cuántos lleva que no suman. El menú «My Breaks» enseña el mismo número que el bloqueo y una línea con los que no cuentan.

## La página `/votatus20`

Desde el 21 dic 2026 por la noche es **la urna**: todo el catálogo publicado, no el Top. Narciso: «quiero que sea totalmente libre, imparcial, y que no condicionemos de ninguna manera cómo se vota. Cogerlos del Top 100 ya está condicionando, y eso va a hacer que los votos se acaben sumando siempre en las mismas canciones». Hasta ese día salían las 300 más votadas barajadas.

- **Qué entra:** todas las filas publicadas de `chart_featured_tracks` (tienda) y `chart_vinyl_tracks` (YouTube). 29.450 temas ese día, ya sin repetidos. Todo tiene audio: no hace falta filtro de «se puede escuchar».
- **Orden aleatorio, fijo por cuenta** (`voteOrderKey(semilla, id)`, semilla = id de la cuenta): no cambia al recargar, al pulsar un «+» ni al tocar un filtro. Dos cuentas ven barajas distintas.
- **Tandas de 50** (`VOTE_POOL_BATCH`) con «Cargar más canciones». **En una tanda no se repite artista** (remixers incluidos): Ondamike firma 1 de cada 21 temas y sin esto ocuparía la lista. Sus temas no se pierden, salen en tandas posteriores. Con el buscador en uso esa regla no se aplica: quien busca un artista quiere ver sus temas seguidos.
- **Filtros, todos encendidos al entrar.** Apagar quita; nada viene preseleccionado.
  - Época: 2026 · 2020–2025 · 2010–2019 · 2000–2009 · antes de 2000. Los 38 temas sin año solo salen con todas las épocas encendidas.
  - Escena: España · Reino Unido · EE. UU. · Australia y NZ · Rusia y Este · Resto del mundo · Sin clasificar. Es el **país de la ficha del artista**; si ninguno de los acreditados tiene ficha, el del sello. Una colaboración cuenta en la escena de cada acreditado. `artists.country` mezcla códigos y nombres («UK», «Australia», «Ukraine»): `scenesFromCountry` entiende los dos.
  - Formato: tienda (preview) · YouTube (tema entero).
- **Buscador** por artista, sello o título. Todas las palabras tienen que estar. Busca dentro de lo que esté encendido.
- **Sin puestos ni recuentos de votos**, y **sin los temas que la cuenta ya tiene guardados**. El número que se ve arriba es cuántas canciones hay con esos filtros, no votos.
- **Una exclusiva o un adelanto es una fila más**: sin fondo amarillo, sin banner rojo, sin PLAY FULL y sin DESCARGAR (decisión de Narciso, para no empujar el voto). La exclusiva suena entera igual. Solo en esta página: en el resto de listas sigue como siempre.
- `noindex`.
- **`/topoptimal` (pestañas Actual e Histórico) y `/topalltimes` no cambian de oficio.** No convertirlos en la página de votar.

Cómo está hecho: `GET /api/public/charts/section?kind=vote&seed=&eras=&scenes=&formats=&q=&batch=` (respuesta `private, no-store`, porque depende de la cuenta). `loadVoteBatch` (`src/lib/charts-sections.ts`) guarda 5 min en la lambda un índice fino del catálogo (id, época, escenas, artistas, texto del buscador), leído **por cursor** con el cliente cacheado; filtra, ordena con la semilla, corta la tanda y solo entonces pide las fichas completas de esos 50. En pantalla solo hay 50 canciones por tanda; lo que pesa es el índice. La primera versión lo leía en 60 páginas seguidas y tardaba unos 10 s en frío: Narciso lo notó al estrenarla. Ahora la tabla de tienda se lee en **ocho tramos del id a la vez**, cada uno por cursor (unos 2 s en frío), y un índice caducado **se sirve tal cual y se rehace por detrás** (`waitUntil`): solo espera la primera petición de cada lambda. Con el índice en memoria, 150 ms. No volver a leerlo en una sola fila ni pasar a `range()`.

Lo medido ese día, que es por lo que la lista es así: el puesto 100 del Top tenía 7 «+» y el 300, 4; en 30 días, 2.455 «+» de 50 cuentas sobre 1.797 temas, el 96 % en temas de 2020 en adelante. Por escena: España 10.746 temas, Reino Unido 8.335, EE. UU. 7.495, Australia 964, Resto del mundo 869, Rusia y Este 489, sin clasificar 2.116 (una colaboración cuenta en varias).

**Pendiente, segunda entrega:** pestaña «Lo que ya has escuchado» (los temas que la cuenta ha oído y no tiene guardados). La urna es la pestaña principal.

## Cómo se calcula

- Arranque (`useSavesGate`, `src/hooks/useUserData.ts`): lee el **20.º «+» más reciente**. Si cae dentro de la ventana, la cuenta queda abierta hasta que ese «+» cumpla 30 días; esa hora se guarda en `ob_saves_gate_open2:<uid>`. Si no, un HEAD cuenta los «+» de la ventana. (La clave lleva un «2» desde el 22 dic 2026: las horas apuntadas antes contaban los votos a uno mismo.)
- Con la lista de Mis Tracks cargada, el contador en vivo es `savesInWindow(savedChartTracksCache)`; un «+» recién puesto sin `created_at` cuenta como «ahora».
- **Cuenta con ficha reclamada:** el navegador no sabe qué créditos lleva cada guardado (hay «+» sin snapshot), así que el recuento se lo da el servidor: `GET /api/vote-standing?gate=1` devuelve `count` (sin los propios), `own` (los que no cuentan) y `openUntil`. Se pide al arrancar y otra vez 400 ms después de cada «+», cuando ya está guardado. El contador de esas cuentas tarda ese medio segundo en moverse. Las demás cuentas siguen contando en el navegador, sin esa llamada.
- Qué «+» es propio lo decide `loadOwnGateSaveIds` (`src/lib/artist-self-credit.ts`): nombres de las fichas reclamadas por la cuenta contra el crédito de la fila viva del tema (artistas y remixers del `mix_name`); si la fila ya no existe, contra el snapshot del guardado. Es el mismo cruce que quita ese voto del Top 100 (`isArtistSelfCreditSave`), limitado al claim.
- **Si la lectura falla, no se bloquea** (falla abierta).
- El servidor del concurso repite la cuenta con `savesGateWindowStartIso()` y resta los propios.

## Código

| Pieza | Dónde |
|---|---|
| Constantes y rutas | `src/lib/saves-gate.ts` (`MIN_SAVES_TO_UNLOCK = 20`, `SAVES_GATE_WINDOW_DAYS = 30`) |
| Bienvenida, sombreado, barra, celebración, aviso de invitado | `src/components/SavesGate.tsx` (montado en `src/app/[lang]/layout.tsx`) |
| Recuento en el cliente | `useSavesGate`, `markSavesGateOpen` en `src/hooks/useUserData.ts` |
| Página de votar | `src/app/[lang]/votatus20/page.tsx` → `CommunityMonthlyTop` (`pickMode`) |
| Urna (tandas del catálogo) | `loadVoteBatch` en `src/lib/charts-sections.ts`; `kind=vote` en `src/app/api/public/charts/section/route.ts`; casillas y baraja en `src/lib/saves-gate.ts` (`VOTE_ERAS`, `VOTE_SCENES`, `VOTE_FORMATS`, `voteOrderKey`) |
| Estilos | `src/app/globals.css` (`ob-saves-locked`, `ob-saves-pick`) |
| Votos a uno mismo (ficha reclamada) | `loadOwnGateSaveIds` en `src/lib/artist-self-credit.ts`; `?gate=1` en `src/app/api/vote-standing/route.ts` |
| Regla del concurso | `src/app/api/parkineo/tracks/route.ts` |
| Vista admin | `/administrator/users`, columna **Ult. 30**: verde con 20 o más, rojo por debajo. Ya sin los votos a uno mismo |

## Cifras

| Momento | Cuentas | Con algún «+» en 30 días | Con 20 o más en 30 días | Entre 1 y 19 |
|---|---|---|---|---|
| Lanzamiento (21 dic, mañana) | 219 | — | 12 | — |
| 21 dic, 21:00 | 222 | 50 | 17 | 33 |

Votos a uno mismo, 22 dic por la mañana: 45 cuentas con ficha reclamada, 10 con algún «+» en 30 días, 117 «+» propios. Cuatro estaban abiertas solo con ellos y pasaron a bloqueadas: Dj Guanxe (47 «+», 45 propios), Prato (20 de 20), Mr Juanma Montero (20 de 20) y Afghan Headspin (19 de 20). De 30 cuentas abiertas quedaron 26. Godino (20, ninguno propio) no cambia.

Para volver a medir: leer `saved_chart_tracks` con `created_at` de los últimos 30 días, **por cursor** (`id > último`), y contar por `user_id`. Nunca páginas `range()` en paralelo.

## Seguimiento tras el lanzamiento

Narciso pidió el 23 dic 2026 ir anotando aquí cada corte: «esto es información relevante». Cada corte nuevo se añade debajo, con su hora, sin borrar los anteriores.

Cómo se mide: todos los «+» de `saved_chart_tracks` leídos por cursor; «desde la activación» = `created_at` desde el **21 dic 2026, 16:05** (hora de Madrid), cuando se subió el bloqueo. «Sin admin» quita las cuentas con `profiles.role = admin`. La tabla solo guarda los «+» que siguen puestos: uno quitado después no cuenta. Antes del bloqueo, los 30 días previos (sin admin) sumaron 2.072 votos de 44 cuentas, **69 al día**, con entre 2 y 9 cuentas votando cada día.

| Corte | Horas desde la activación | Votos desde la activación | % de todos los «+» de la historia | Sin admin | Cuentas que han votado | Temas distintos | Cuentas que nunca habían votado |
|---|---|---|---|---|---|---|---|
| 22 dic, 19:28 | 27 | 790 | 6,4 % (de 12.266) | 784 de 9.880 (7,9 %) | 36 | 707 | 20 (419 votos) |
| 23 dic, 17:21 | 49 | 1.034 | 8,3 % (de 12.486) | 1.014 de 10.086 (10,1 %) | 46 | 909 | 26 (541 votos) |
| 23 dic, 20:36 | 52 | 1.093 | 8,7 % (de 12.545) | 1.068 de 10.140 (10,5 %) | 49 | 952 | 27 (562 votos) |

Por día (sin admin): 20 dic, 49 votos de 5 cuentas · 21 dic, 299 de 14 (todos después de las 16:05) · 22 dic, 608 de 33 · 23 dic hasta las 17:21, 107 de 8 · 23 dic hasta las 20:36, 161 de 11.

Lectura del 23 dic (17:21):

- **Es sobre todo el pago de entrada.** 26 de las 46 cuentas se han quedado en 20 exactos. Solo 7 han votado en dos días o más desde la activación; de las 8 que votaron el 23, 5 ya habían votado el 22. El ritmo de ~690 votos al día no se va a sostener.
- **La prueba real llega con la caducidad.** Quien votó sus 20 el 21–22 dic baja del mínimo hacia el 20–22 ene 2027 y tendrá que volver a votar. Narciso: si cada cuenta que sigue entrando vota 20 cada mes, son 240 al año por cuenta.
- **Concentración:** las cinco cuentas que más votan hacen el 24 % (ayer, 28 %). La primera lleva 98.
- **Votos a uno mismo de fichas reclamadas:** 46 desde la activación. 39 son de antes del arreglo de las 10:32 del 22 dic (Mr Juanma Montero 20 en dos minutos, Afghan Headspin 19 en treinta segundos). Después del arreglo, **Ro73** se votó 7 veces el 22 dic entre las 21:34 y las 21:35; no le contaron: tiene 10 «+» en 30 días, 3 que cuentan, y sigue bloqueado. El arreglo funciona.
- Cuentas registradas: 242 el 22 dic, 253 el 23 dic.

Lectura del 23 dic (20:36): desde el corte de las 17:21, **54 votos de 4 cuentas** (3 de ellas nuevas en la lista). Siguen 27 cuentas paradas en 20 exactos y 7 que han votado en dos días o más. Ningún voto propio nuevo de fichas reclamadas. Cuentas registradas: 255.

### Cuántos entran y no llegan a 20 (23 dic, 22:40)

Sin cuentas admin. «Entrar» = día activo en `user_active_days` (21–23 dic) o último acceso en Auth posterior a la activación; una sesión ya abierta no deja huella en ninguno de los dos, así que alguna cuenta que entró puede faltar. Los votos propios de fichas reclamadas no cuentan.

- **Quien empieza, casi siempre acaba.** 49 cuentas han votado desde la activación y **45 llegaron a 20** (22 de ellas, altas nuevas). Se quedaron cortas **4**: una con 6 que estaba votando en ese momento, una con 1 que había votado hacía una hora, y dos paradas (3 votos hace 25 h, 3 votos hace 54 h). Abandonos claros: **2**.
- **Donde se pierde gente es antes del primer voto.** 22 cuentas entraron y no han votado nada; las 22 siguen bloqueadas. 16 son altas desde la activación.
- **Altas desde la activación: 41.** 22 llegaron a 20, 2 se quedaron a medias y **17 no votaron nada**.
- Cuentas registradas: 259. Unas 190 no han entrado desde la activación.

Miradas una a una (23 dic, 22:50), las 22 que entraron sin votar:

- 17 son altas desde la activación (16) o de esa misma mañana (1), casi todas con Google. 5 son cuentas de antes (octubre a 5 dic) que volvieron.
- **14 de las 22 escucharon algo** sin poner ni un «+»: una 34 temas en 9 minutos, otra 10 en 2 minutos, otra 7 en dos días distintos. Escuchan y no votan.
- 8 no llegaron a escuchar nada.
- 2 volvieron un segundo día y siguieron sin votar.
- Ninguna se quedó sin confirmar el correo (1 alta sin confirmar en todo el periodo, y no está entre estas).
- 3 se habían dado de alta esa misma tarde (20:10, 21:26 y 21:51); aún pueden volver.

### Altas nuevas frente a cuentas de antes (23 dic, 22:52)

| Desde la activación | Cuentas | Llegaron a 20 | A medias | Ningún voto |
|---|---|---|---|---|
| Altas nuevas | 41 | 22 | 2 | 17 |
| Cuentas de antes que han entrado | 31 | 23 | 5 | 3 |

- De las 45 cuentas que han llegado a 20, **22 son altas nuevas**: casi la mitad de quien cumple es gente que no estaba.
- Las altas nuevas que votan lo hacen en el momento: mediana de **2 minutos** entre el alta y su primer voto, y otros 2 entre el primero y el último. Las cuentas de antes tardan una mediana de 22 minutos entre su primer y su último voto.
- De las cuentas de antes que han entrado, solo 6 tenían ya 20 votos en los 30 días anteriores al bloqueo.
- Altas nuevas: 32 con Google y 9 con correo. Cuentas de antes que han entrado: 28 con correo y 3 con Google.

## Agujeros y pendientes

- **Agujero conocido, sin cerrar:** quitar un «+» antiguo y volver a ponerlo cuenta como nuevo (`created_at` del momento). Cerrarlo sería conservar la primera fecha del guardado. No hacerlo hasta que Narciso lo diga.
- Un tema que sale del catálogo y queda huérfano sigue contando en la ventana mientras su fila exista.
- Votarse a uno mismo para abrir la web: **cerrado el 22 dic 2026 para las fichas reclamadas** (arriba). Sigue abierto, a propósito, para el fichado por el editor sin claim y para el familiar: esos «+» no suben el tema ni el nombre, pero sí cuentan para los 20.
- La franja y el objetivo del mes del menú siguen contando los «+» a temas propios (con su tope de 5 al día). Solo se cambió el número grande y el aviso de caducidad. Si Narciso lo pide, es una línea en `/api/vote-standing`.
- Una cuenta a la que se le aprueba el claim mientras tiene apuntada una hora de apertura en su dispositivo sigue abierta hasta esa hora.
- La escena «España» no separa Andalucía de Canarias ni del resto. Si Narciso lo pide, haría falta un dato que hoy las fichas no tienen.
- Pendientes de otras conversaciones, no de esta: correo de aviso a quien se bloquea, y el correo de adelanto.

## Prohibido

- Quitar la ventana de 30 días para volver a «20 de por vida».
- Redirigir a la fuerza en vez de sombrear.
- Enseñar puestos o recuentos en `/votatus20`.
- Volver a sacar la lista de `/votatus20` del Top 100 o de cualquier orden por votos, por escuchas o por fecha. Tampoco dejar un filtro apagado de entrada, ni destacar una fila sobre otra.
- Borrar saves de nadie, ni poner `is_tracks_public = false` como parche.
- Eximir a nadie (admin, jurado) sin que lo pida Narciso.
- Extender lo de los votos a uno mismo al fichaje editorial o al familiar: delata la marca. Tampoco esconder los temas propios de la urna ni impedir el «+»: se guardan, solo no cuentan.

## Cómo trabajar en este repo

- Responder en español. Modificar archivos existentes antes de crear nuevos.
- **No** arrancar `npm run dev` ni probar en `localhost`. **No** lanzar `npm run build`.
- Antes de subir: `npx tsc --noEmit` y `npx eslint` de los archivos tocados.
- Commit y push directo a `main`. Antes del push: «Si pide permiso, es **optimalbreaks**». Narciso lo prueba en la web desplegada.
- Base de datos: el agente la lee con `.env.local` (`node --env-file=.env.local`, `NODE_TLS_REJECT_UNAUTHORIZED=0`). Nunca pasar SQL a Narciso ni repetir la clave de servicio.
- Lecturas públicas con caché; tablas grandes por cursor.
- Si cambias la regla, actualiza este documento, `docs/USER_ENGAGEMENT.md` (*Saves gate*), los dos README y la regla `.cursor/rules/top100-auto-voto-artistas.mdc`.
