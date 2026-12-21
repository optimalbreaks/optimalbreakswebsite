# Vota tus 20 — bloqueo por votos (21 dic 2026)

Documento para el chat que siga este tema. Léelo entero antes de tocar nada. La gamificación (contador y franjas en el menú «My Breaks») va en otro documento: [`docs/VOTOS_GAMIFICACION.md`](./VOTOS_GAMIFICACION.md).

## La idea, en palabras de Narciso

«La aplicación es gratis. Solo te pedimos los votos y, si no votas, no participas, pues no la puedes utilizar.» Y: «Siempre tiene que haber 20 temas votados en los últimos 30 días.» Cuando se midió el impacto y salió que se bloqueaban 38 cuentas, dijo: «No pasa nada que se bloqueen, y cuando entren, pues tienen que ponerse al día de votos.»

## La regla

- Una cuenta con sesión tiene la web **abierta** mientras tenga **20 o más «+»** (`saved_chart_tracks`) con `created_at` en los **últimos 30 días**.
- Ventana **móvil**: si baja de 20 porque los votos antiguos salen de los 30 días, se vuelve a bloquear y tiene que ponerse al día.
- **Sin exentos**: admin, jurado, concursantes y colaboradores pasan por lo mismo.
- **Sin sesión**: la web se navega, pero ni ▶ ni «+». Cada play abre el aviso «Entra para escuchar» (`GuestPlayNotice`), con «Registrarme / Entrar» y vuelta a la misma página. Detalle en la regla `reproductor-exclusion-audio` › *Sin sesión no suena nada*.
- Voto del concurso (`/api/parkineo/tracks`): la misma regla, `403 saves_required`. Las notas ya dadas se quedan y cuentan.

## Qué ve la cuenta bloqueada

1. **Bienvenida**, la primera vez en ese dispositivo (`ob_saves_gate_welcome:<uid>`): «Hola, …», funcionalidad limitada, elige 20.
2. Puede pasear por la web con el menú de arriba, pero **toda página sale sombreada** con un banner central («Vota tus 20 canciones», «Llevas N; te quedan M») que lleva a **`/[lang]/votatus20`**. No se redirige a la fuerza.
3. Abiertas sin sombrear: `/votatus20`, login, reset, auth y las páginas legales (`savesGateAllowsPath`).
4. En `/votatus20`: barra fija bajo el menú con el contador («5 votadas · te quedan 15») y 20 casillas. El pie va apagado.
5. **Al llegar a 20**: celebración con confeti y botones para seguir adonde iba, ir al concurso, a almas gemelas o al Top histórico. La web queda abierta mientras mantenga los 20 en 30 días.

## La página `/votatus20`

- Es el Top 100 de temas (`CommunityMonthlyTop` con `pickMode`), en **orden aleatorio** con semilla por cuenta y bloque de 100 (`seededShuffle`): el orden no cambia al recargar ni al pulsar un «+».
- **Sin puestos ni números**, y **sin los temas que la cuenta ya tiene guardados**.
- «Cargar 100 canciones más» trae otros 100, también al azar (hasta `COMMUNITY_TOP_LOCKED_MAX`).
- `noindex`.
- **`/topalltimes` no cambia.** No convertirlo en la página de votar.

## Cómo se calcula

- Arranque (`useSavesGate`, `src/hooks/useUserData.ts`): lee el **20.º «+» más reciente**. Si cae dentro de la ventana, la cuenta queda abierta hasta que ese «+» cumpla 30 días; esa hora se guarda en `ob_saves_gate_open:<uid>`. Si no, un HEAD cuenta los «+» de la ventana.
- Con la lista de Mis Tracks cargada, el contador en vivo es `savesInWindow(savedChartTracksCache)`; un «+» recién puesto sin `created_at` cuenta como «ahora».
- **Si la lectura falla, no se bloquea** (falla abierta).
- El servidor del concurso repite la cuenta con `savesGateWindowStartIso()`.

## Código

| Pieza | Dónde |
|---|---|
| Constantes y rutas | `src/lib/saves-gate.ts` (`MIN_SAVES_TO_UNLOCK = 20`, `SAVES_GATE_WINDOW_DAYS = 30`) |
| Bienvenida, sombreado, barra, celebración, aviso de invitado | `src/components/SavesGate.tsx` (montado en `src/app/[lang]/layout.tsx`) |
| Recuento en el cliente | `useSavesGate`, `markSavesGateOpen` en `src/hooks/useUserData.ts` |
| Página de votar | `src/app/[lang]/votatus20/page.tsx` → `CommunityMonthlyTop` (`pickMode`) |
| Estilos | `src/app/globals.css` (`ob-saves-locked`, `ob-saves-pick`) |
| Regla del concurso | `src/app/api/parkineo/tracks/route.ts` |
| Vista admin | `/administrator/users`, columna **Ult. 30**: verde con 20 o más, rojo por debajo |

## Cifras

| Momento | Cuentas | Con algún «+» en 30 días | Con 20 o más en 30 días | Entre 1 y 19 |
|---|---|---|---|---|
| Lanzamiento (21 dic, mañana) | 219 | — | 12 | — |
| 21 dic, 21:00 | 222 | 50 | 17 | 33 |

Para volver a medir: leer `saved_chart_tracks` con `created_at` de los últimos 30 días, **por cursor** (`id > último`), y contar por `user_id`. Nunca páginas `range()` en paralelo.

## Agujeros y pendientes

- **Agujero conocido, sin cerrar:** quitar un «+» antiguo y volver a ponerlo cuenta como nuevo (`created_at` del momento). Cerrarlo sería conservar la primera fecha del guardado. No hacerlo hasta que Narciso lo diga.
- Un tema que sale del catálogo y queda huérfano sigue contando en la ventana mientras su fila exista.
- Pendientes de otras conversaciones, no de esta: correo de aviso a quien se bloquea, y el correo de adelanto.

## Prohibido

- Quitar la ventana de 30 días para volver a «20 de por vida».
- Redirigir a la fuerza en vez de sombrear.
- Enseñar puestos o recuentos en `/votatus20`.
- Borrar saves de nadie, ni poner `is_tracks_public = false` como parche.
- Eximir a nadie (admin, jurado) sin que lo pida Narciso.

## Cómo trabajar en este repo

- Responder en español. Modificar archivos existentes antes de crear nuevos.
- **No** arrancar `npm run dev` ni probar en `localhost`. **No** lanzar `npm run build`.
- Antes de subir: `npx tsc --noEmit` y `npx eslint` de los archivos tocados.
- Commit y push directo a `main`. Antes del push: «Si pide permiso, es **optimalbreaks**». Narciso lo prueba en la web desplegada.
- Base de datos: el agente la lee con `.env.local` (`node --env-file=.env.local`, `NODE_TLS_REJECT_UNAUTHORIZED=0`). Nunca pasar SQL a Narciso ni repetir la clave de servicio.
- Lecturas públicas con caché; tablas grandes por cursor.
- Si cambias la regla, actualiza este documento, `docs/USER_ENGAGEMENT.md` (*Saves gate*), los dos README y la regla `.cursor/rules/top100-auto-voto-artistas.mdc`.
