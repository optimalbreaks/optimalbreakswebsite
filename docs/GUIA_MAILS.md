# Guía de correos — campañas y Auth

Punto de partida para **cualquier mail que mandemos** desde Optimal Breaks. Dos canales distintos; no mezclarlos.

| Canal | Quién envía | Para qué | Dónde vive |
|--------|-------------|----------|------------|
| **Auth** | Supabase (plantillas del dashboard; SMTP propio opcional) | Confirmar cuenta, recuperar contraseña, magic link, invite | [`mailing/supabase/`](../mailing/supabase/) + [`mailing/supabase/README.md`](../mailing/supabase/README.md) |
| **Campaña / producto** | Panel **`/[lang]/administrator/mailing`** (SMTP OVH, `contacto@optimalbreaks.com`) | Tops, recordatorios y guías a cuentas confirmadas | Este archivo + `src/lib/mailing/` |

**Hay panel de campañas** en `/[lang]/administrator/mailing` (31 oct 2026, `841d8c5e`). Cuatro moldes: Top 10, tops de octubre, recordatorio para montar la lista, funcionalidades de la web. La IA escribe el HTML con el ranking real (sin cifras de votos) y el envío sale por el mismo SMTP, de dos en dos, mientras la página sigue abierta. Prueba siempre a `contacto@` antes de lanzar. Bajas en `mail_suppressions`. El script de abajo sigue sirviendo para una campaña hecha a mano fuera del panel.

---

## 1. SMTP (OVH)

Credenciales **solo** en `.env.local` (nunca `NEXT_PUBLIC_`, nunca Git). Plantilla: [`.env.local.example`](../.env.local.example).

```
SMTP_HOST=ssl0.ovh.net
SMTP_PORT=465
SMTP_SECURE=1
SMTP_USER=contacto@optimalbreaks.com
SMTP_PASS=
SMTP_FROM=Optimal Breaks <contacto@optimalbreaks.com>
```

- Host/puerto oficiales OVH Europa: `ssl0.ovh.net` **o** `smtp.mail.ovh.net`, **465 SSL**.
- En redes con inspección TLS (Acttax): `NODE_TLS_REJECT_UNAUTHORIZED=0` solo en esa sesión PowerShell, igual que el resto de scripts.
- `From:` = la misma cuenta OVH. No inventar otro remitente (acaba en spam o rechazo).
- Desactivar **tracking de enlaces** del proveedor si se usa el mismo SMTP en Supabase Auth: reescribe URLs y rompe `token_hash`.

Dependencia: **`nodemailer`** (dev). El script no corre en Vercel.

---

## 2. Cómo se manda (invariantes)

Script: `scripts/enviar-campana-mail.mjs` · npm: `npm run mail:campaign`.

| Flag | Qué hace |
|------|----------|
| `--dry-run` | Lista audiencia + escribe HTML. **Cero envíos.** |
| *(sin flag = `--test`)* | Manda **un** correo a `SMTP_USER` con barra **BORRADOR**. |
| `--send` | Uno a uno a la audiencia. **Solo cuando el editor lo pida explícitamente.** |

Reglas que no se negocian:

1. **Nunca** `--send` en el mismo turno en que se diseña. Primero `--test` a `contacto@`, el editor mira Outlook/Gmail, luego «mándalo».
2. **Uno a uno**, no un CCO masivo a toda la audiencia. Pausa **1,5 s** (`SEND_GAP_MS`) entre envíos (OVH y spam).
   **Copia a `contacto@`:** todo mail a un usuario (campaña o transaccional) lleva **Cc: contacto@optimalbreaks.com** para ver que salió. Si el To ya es contacto (borrador), no se duplica. Los de Auth (Supabase) no pueden llevar copia.
3. **Solo emails confirmados** (`email_confirmed_at`). Sin confirmar = no hay destinatario.
4. **Excluir** `SMTP_USER`, `contacto@optimalbreaks.com`, `contacto@eskaladigital.com`.
5. Saludo y cifras **por persona** (`display_name` / primer nombre + recuento suyo). El resto del HTML (listas, portadas) se reutiliza.
6. Pie: aviso de producto, no newsletter. Baja en un clic (`mailto:contacto@…?subject=Baja`) + cabecera `List-Unsubscribe`.
7. **No destapar vergüenzas de la comunidad:** no decir cuántos usuarios sostienen el Top, ni «el nº 1 tiene 7 votos». Sí se puede decir **cuántos ha guardado esa persona** y una referencia suave a «unas 50» como perfil que usa la lista.

Primera campaña (26 ago 2026): **Mis Tracks / Top 100**. Audiencia = confirmados con **&lt; 100** canciones únicas. 35 enviados, 0 fallos; 7 sin confirmar fuera; editorial fuera.

Segunda (31 oct 2026): **No seas lechón**. Audiencia = 123 cuentas con el correo confirmado (sin las de baja y sin los buzones editoriales). 123 enviados, 0 fallos al cerrar. Cada persona recibió temas del top que aún no tenía en Mis Tracks. OVH corta `contacto@` a **200 mensajes por hora** y la copia editorial cuenta el doble: la tanda se partió en tres (101, luego 16, luego 6) hasta vaciar la cola.

Tercera (20 dic 2026): **concurso de productores** (Parkineo). Se prepararon tres borradores en `/administrator/mailing`, los tres `libre` con audiencia «Cuentas confirmadas» (202 ese día) y probados solo en `contacto@`. Narciso eligió el 1 y los otros dos se archivaron. Lanzada a las 21:45 en tandas de 85 con 65 minutos entre una y otra (170 mensajes con la copia, por debajo del tope de OVH). Entre tandas la campaña queda en pausa: **no** pulsar «Reanudar» en el panel, que manda lo pendiente de golpe. Tandas a las 21:47 (86), 22:55 (86) y 00:00 (30). Cerrada a las 00:00 del 21 dic 2026: **202 enviados, 0 fallos, 0 saltados**.

| Borrador | Asunto | Qué enseña |
|---|---|---|
| 1 · cartel | Vota en el concurso de productores / Vote in the producers contest | La tarjeta del concurso (`/images/opengraph/sections/parkineo-concurso.png`), tres pasos para votar y los logos de los tres sellos |
| 2 · los temas | Ya suenan los temas del concurso / The contest tracks are playing | Los temas de la fase viva por orden alfabético, cada uno con play y votar (`/parkineo/concurso#tema-<slug>`), y la escalera 20 → 10 → 5 → 3 → final |
| 3 · carta | Te pedimos el voto: concurso de productores / We ask for your vote | Texto corto, un botón y el premio |

Narciso prefiere el 1 (20 dic). En Outlook el nombre de cada sello salía al lado del logo y los botones se quedaban pequeños: Outlook ignora `display:block` y el `padding` de un `<a>`. Logo y nombre van ahora en filas de tabla y el relleno del botón está en la celda. El amarillo del número de cada paso tampoco llenaba su casilla (tabla con `border` y celda con `border-right`): el marco y la raya son ahora celdas negras, sin bordes CSS. Corregido solo en el 1. Asunto elegido por Narciso: **CONCURSO - No seas lechón y vota**.

El HTML está escrito a mano: **no** pulsar «Generar» en esos borradores (la IA lo pisa). El 2 lleva la lista de temas de ese día (4): si entran más antes de enviar, se rehace. Ninguno dice cuántos temas ni cuántos votos hay. Con 202 cuentas y el tope de OVH, el envío son tres tandas, una por hora.

---

## 3. Diseño (reutilizar)

Estética **fanzine / papel**: misma paleta que Auth y firmas (`mailing/firma-v11-outlook-native.html`, `mailing/supabase/01-confirm-sign-up.html`).

| Token | Hex | Uso |
|-------|-----|-----|
| Papel de fondo | `#d4c9b8` | `body` |
| Tarjeta | `#e8dcc8` | Bloque principal |
| Tinta | `#1a1a1a` | Bordes 3–4 px, cabeceras |
| Rojo OB | `#d62828` | Marca, botones `+` |
| Amarillo cinta | `#f7e733` | Franja, número de ranking |
| Texto secundario | `#4a4238` | Metadatos |

**Outlook-first:** tablas `role="presentation"`, estilos **inline**, sin flex/grid, sin `rgba` en fondos de bloque (Outlook los tira). Ancho **600 px**. Franja superior negra/amarilla a celdas, no CSS `repeating-linear`. Botón = `td` con `bgcolor` + `<a>` con padding (no `border-radius`).

**Estructura de una campaña tipo:**

1. Franja advertencia + cinta amarilla.
2. Marca `OPTIMAL` + `BREAKS` en rojo.
3. **Selector de idioma** (barra negra: `Español · English` → anclas `#mail-es` / `#mail-en`). No es un toggle: el correo no ejecuta JS. En Gmail/Outlook el ancla **a veces** no salta; por eso los **dos** textos van uno debajo del otro (ES primero, EN en fondo `#ddd3c2`).
4. Cuerpo: 2 párrafos por idioma. Tono de **colega cercano**, no marketing ni limosna. Sin «tienes que», sin «herramienta más potente» en bucle.
5. Listas (si aplica): fila con **nº amarillo | portada | título+artistas | botón**.
6. CTA final + pie negro.

HTML de referencia generado: [`mailing/save-tracks-top100.html`](../mailing/save-tracks-top100.html) (se sobrescribe en cada `--test` / `--send`; no editar a mano como fuente de verdad — la fuente es el script).

---

## 4. Portadas e imágenes (Outlook + Beatport)

**Problema:** Beatport (`geo-media.beatport.com`) sirve **WebP**. Outlook de escritorio **no lo pinta** (icono roto). YouTube (`i.ytimg.com`) sí: JPEG.

**Solución de campaña (no negociable para mails con portadas):**

1. Bajar la imagen (URL local `public/` o remota; Beatport/YouTube vía **`/api/og/image-proxy`**).
2. **`sharp`** → JPEG cuadrado (p. ej. 128 / 96 px, quality ~82).
3. Incrustar como **CID** (`cid:ob-t1@optimalbreaks.com`) en `nodemailer` `attachments` (`contentDisposition: 'inline'`).
4. En el HTML del correo: `<img src="cid:…">`. En el HTML de disco (preview): `data:image/jpeg;base64,…`.

**Prohibido** en el mail: `<img src="https://geo-media.beatport.com/…">` o WebP. Tampoco depender de que Outlook descargue el proxy: CID no pide red.

Proxy existente (web / OG): [`src/app/api/og/image-proxy/route.ts`](../src/app/api/og/image-proxy/route.ts) — hosts: Beatport, Discogs, `i.ytimg.com`, `img.youtube.com`. El mail lo usa solo para **bajar** y convertir; el usuario final no lo ve.

---

## 5. Idioma (ES / EN, 50/50)

No hay `preferred_lang` en `profiles`. No adivinar por país ni por `/es` vs `/en` de la última visita.

**Campaña actual:** un solo correo **bilingüe**.

- Asunto corto en los dos: `Tus 10 breaks / Your 10 tracks`.
- Texto ES + texto EN (mismos hechos, no traducción palabra a palabra).
- Listas **una vez** (títulos/artistas ya en inglés de Beatport). Botones `+ / Save`, `Ficha / Page`.
- Enlaces de charts: `/es/…` y `/en/…` en el pie.

**Más adelante (mejor):** columna `profiles.locale` o último idioma de sesión → un idioma por persona y el mail se acorta. Hasta entonces, no mandar dos campañas distintas «por si acaso».

Un **language switcher** de web **no existe** en email. Lo más cercano: anclas `#mail-es` / `#mail-en`. Tratarlas como atajo, no como ocultar el otro idioma.

---

## 6. Enlaces y «guardar desde el mail»

Gmail/Outlook **no pueden** pulsar el `+` de la web. El botón `+ / Save` abre el **deep-link** del tema:

- chart / featured → `https://www.optimalbreaks.com/es/charts?play=chart|featured:<uuid>&week=…`
- vinyl → `…/es/charts?play=vinyl:<uuid>`
- beatport_top → ficha `…/es/artists|labels/<slug>?play=beatport:<id>`

Si el usuario **está logueado**, el `+` está en la fila. Si no, el flujo de login. No prometas «un clic y ya está votado».

Helpers de paths: [`src/lib/share-track.ts`](../src/lib/share-track.ts). Ranking vivo: `GET /api/public/charts/community-monthly?limit=10`.

---

## 7. Audiencia (esta campaña y cómo clonar)

Hoy, en `listAudience()`:

- `profiles` + `auth.admin.listUsers`
- recuento **único** `track_source:track_id` en `saved_chart_tracks` (paginar de 1000)
- entra si: email confirmado, **&lt; `SAVE_CAP` (100)**, no está en `SKIP_EMAILS`

El 20 dic 2026 había 226 cuentas y 202 en la audiencia: 21 con el correo sin confirmar, 2 de baja y la editorial. Ese día Narciso pidió borrar las 21 sin confirmar. Ninguna había entrado nunca ni tenía nada guardado (saves, temas, votos, marcas, ficha); quedan 205 cuentas. Antes de repetir un borrado así se comprueba lo mismo, cuenta por cuenta: una con datos no se borra.

Para la **siguiente** campaña: cambiar el filtro (p. ej. 0 saves, sin login en 30 días, artistas sin claim). No reenviar el mismo HTML a quien ya lo recibió sin un criterio nuevo. Si hace falta no repetir: ampliar `mail_dispatches` con `kind = campaign` (o una tabla `mail_sends` aparte) cuando haya segunda tanda.

### Registro de envíos transaccionales (`mail_dispatches`)

Molde Furgocasa (`booking_email_dispatches`): cada intento deja fila (no el cuerpo). Kinds actuales: `claim_approved`, `booking_new`, `parkineo_published` (sesión de Parkineo publicada; el id va en `metadata.session_id`), `parkineo_contest` (tema del concurso que entra en una fase; `metadata.track_id` y `metadata.contest_phase`; migración **120**; el mismo kind con `metadata.source = parkineo_contest_advance` es el aviso a quien pasa un corte, `notifyParkineoContestAdvanced`: borrador enviado a contacto@ el 20 dic 2026 y sin enganchar al corte hasta que Narciso lo apruebe). Status: `sent` / `failed` / `skipped` (sin SMTP o email sin confirmar). Columnas útiles: `to_email`, `cc_email`, `subject`, `smtp_message_id`, `error_message`, `claim_id` / `booking_request_id`. Un booking solo puede tener un `sent` (índice único); un claim registra cada reenvío. Panel: `/administrator/mails`. Migración `076_mail_dispatches.sql`. El 8 sep 2026 al aprobar BABU no hay fila: la tabla no existía.

Bookings ([`docs/GUIA_IMPLEMENTACION_BOOKINGS.md`](./GUIA_IMPLEMENTACION_BOOKINGS.md) §8): el aviso «tienes una solicitud nueva» ya corre en **`src/lib/transactional-mail.ts`** (mismo SMTP; el POST de `/api/booking-requests` lo dispara en `waitUntil` y **escribe** `mail_dispatches`). Al aprobar un claim se manda **ficha verificada** (interruptor cerrado hasta que el artista encienda «Abierto») y se registra igual. Borrador a contacto@: `npx tsx scripts/enviar-mail-claim-aprobado.ts`. Preview: [`mailing/claim-approved.html`](../mailing/claim-approved.html). El anuncio de launch a toda la base sigue siendo este script. No montar Resend solo para uno de esos usos. Una bala de «anuncio a toda la base»: no gastarlas en drips. Pon **`SMTP_*` también en Vercel** o el aviso de booking no saldrá en producción.

---

## 8. Nueva campaña (checklist)

1. Copiar funciones de diseño del script (`warnStripe`, `ctaBtn`, `thumbImg`, `sectionHead`, `jpegThumb` + CID). No empezar un HTML suelto en Word.
2. Redactar **ES y EN** (2 párrafos). Tono cercano. Cero cifras de comunidad.
3. Si hay portadas: pipeline JPEG/CID. Probar **Outlook escritorio** (WebP se ve bien en Gmail y engaña).
4. `--dry-run` → revisar lista impresa.
5. `--test` → solo `contacto@optimalbreaks.com`. Asunto con `[BORRADOR]`.
6. El editor dice «mándalo». Entonces `--send`.
7. Anotar en esta guía: fecha, asunto, N enviados, criterio de audiencia, fallos.

### Campañas 30 dic 2026: No seas lechón

Narciso las vio y pidió mandarlas. Envío uno a uno, Cc a `contacto@`. Confirmados; fuera bajas y buzones editoriales. Sin confirmar: 3 de lista vacía, no se les escribe.

| Campaña | Asunto | Criterio | Enviados |
|---|---|---|---|
| `933a0b98-afc0-44ab-8f28-294ba48bd427` | No seas lechón: tu lista sigue vacía | 0 «+» de por vida | **120**, 0 fallos |
| `f25cd4f5-aef1-46aa-9d0c-fb60a33f7162` | No seas lechón: te has quedado en {{SAVES}} | 20–24 «+» en 30 días y sin voto en 7 días. `{{SAVES}}` = esos 20–24, no el total de por vida | **34**, 0 fallos |

Cierre 23:25 Madrid. Primera tanda 93 (22:17–22:21): OVH cortó a 200 mensajes/hora con la copia. Pausa hasta las 23:22. Segunda tanda: 25 + 34. Los 2 que cayeron por cuota se reintentaron y salieron. El segundo mail **no** se lanzó desde el panel: allí la audiencia sigue en `confirmed`. HTML del cómic: sofá, transformación, episodio 59 s, sin lista de temas. CTA `/es/votatus20`.

En redes Acttax:

```powershell
$env:NODE_TLS_REJECT_UNAUTHORIZED='0'
npm run mail:campaign -- --dry-run
npm run mail:campaign -- --test
npm run mail:campaign -- --send
```

---

## 9. Qué no es esto

- **No** es el canal de Auth. Las plantillas Go de Supabase (`{{ .TokenHash }}`) no se generan aquí.
- **No** hay cron ni envío desde Vercel.
- **No** secuencias semanales. Cada mail es un producto o un favor puntual.
- Las firmas `mailing/firma-*.html` son para el cliente de correo del editor, no para campañas.

---

## 10. Archivos

| Ruta | Rol |
|------|-----|
| `scripts/enviar-campana-mail.mjs` | Fuente: HTML + audiencia + SMTP |
| `mailing/save-tracks-top100.html` | Último HTML generado (preview) |
| `mailing/supabase/*.html` | Auth (pegar en dashboard) |
| `mailing/firma-*.html` | Firmas Outlook |
| `.env.local` / `.env.local.example` | `SMTP_*` |
| `src/app/api/og/image-proxy/route.ts` | Proxy de portadas (descarga) |
| `src/lib/transactional-mail.ts` | Avisos de booking y de ficha verificada (SMTP OVH; registra `mail_dispatches`; borrador claim: `scripts/enviar-mail-claim-aprobado.ts`) |
| `src/app/[lang]/administrator/mails/page.tsx` | Panel del registro de envíos |
| `mailing/claim-approved.html` | Último HTML del borrador de ficha verificada |

---

*English:* Campaign mail is **local nodemailer + OVH SMTP**, not Supabase Auth. Design = paper/ink tables, bilingual ES then EN with `#mail-es` / `#mail-en` anchors (no JS switcher). Artwork = download → **sharp JPEG → CID** (Beatport WebP breaks Outlook). Always `--test` to `contacto@` before `--send`. Never publish community vote totals. First send: 26 Aug 2026, My Tracks / Top 100, 35 confirmed users with &lt; 100 unique saves.
