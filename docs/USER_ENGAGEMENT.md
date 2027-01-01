# User engagement: favorites, ratings, attendance, **saved chart tracks** (Optimal Breaks)

What a **logged-in user** can do today on the public site and in **My Breaks**, and which Supabase tables are involved.

**Cómo se mide el engagement (Narciso, 30 dic 2026).** La conversión de la web **no es económica**: un usuario **se registra y vota temas**. El voto es el «+» (`saved_chart_tracks`). El Top 100 sale de esos votos; de ahí el lechón, el bloqueo de 20 y pedir votos. GA4 cuenta visitas; no ve el «+». Las escuchas (`track_play_events`) y el tiempo de escucha (`user_listen_days.seconds`, desde el 22 dic 2026) dicen si además oye. Las altas y los logins son el primer paso de la conversión. El concurso se lee después, como contexto. **Los favoritos y los corazones apenas cuentan:** corazones de artista, sello, evento o Parkineo, mixes guardados, vistos en vivo y valoraciones. Siguen en la ficha y en Mis Breaks; no son el termómetro de si la web se usa.

| Medida | Tabla | Qué es |
|---|---|---|
| Escuchas | `track_play_events` | Un play de tema. El anónimo suma al total y no cuenta como oyente. Desde el 21 dic 2026, sin sesión no suena. |
| Tiempo | `user_listen_days.seconds` | Segundos de escucha por cuenta y día de Madrid. No hay reloj de página. Antes del 22 dic 2026 no hay serie. |
| «+» | `saved_chart_tracks` | Guardar un tema en Mis Tracks. Es el voto del Top y del bloqueo de 20. |

**Conversión registro + voto (corte 30 dic 2026, 21:13).** 361 cuentas. **238** han votado alguna vez (66 %); 123 no han votado nunca. Diciembre: 178 altas, **111** de ellas ya han votado (62 %). Del 1 al 20: 23 altas, 16 votaron. Del 21 al 30: 155 altas, 95 votaron. En diciembre votaron 164 personas (las otras 53 ya tenían cuenta). 123 llegan a 20 «+» en 30 días. GA4, mismo diciembre: 1.423 visitantes con cookies; el voto no sale de ahí.

**Recordatorios de voto (30 dic 2026, noche).** Narciso pidió mandarlos. «No seas lechón: tu lista sigue vacía» a **120** confirmados con 0 «+». «No seas lechón: te has quedado en {{SAVES}}» a **34** con 20–24 «+» en 30 días y sin voto en 7 días. 0 fallos. Cierre 23:25 Madrid. Detalle: `docs/GUIA_MAILS.md`.

**Las 123 que nunca han votado (corte 30 dic 2026, 21:15).** No es un solo perfil. 104 dejaron el último login en la hora del alta: la mediana entre alta y último login es de segundos. 56 llevan más de 30 días de alta y ninguna ha vuelto en 7 días. Cubos: **60** escucharon y no votaron (753 escuchas, mediana 5,5; 8 oyeron 20 o más; 52 empezaron a oír el día del alta; 22 siguen entrando esta semana, 38 llevan 7 días fuera). **35** se registraron, no oyeron y no volvieron. **23** entraron sin oír ni votar; 18 de ellas son altas desde el 21 y 14 han entrado esta semana. **5** no llegaron a entrar (3 sin confirmar). 37 de las 123 son altas de los últimos 7 días: aún pueden votar. El 21 dic, día del bloqueo, 20 altas y 14 siguen sin voto. 11 cuentas puntuaron el concurso el 20–21 (18 notas) y ahora no tienen ningún «+»; desde el 22, con el mínimo de 20, nadie sin «+» ha puntuado.

Corte 30 dic 2026, 21:05 Madrid, para no confundir volumen: 56.275 escuchas · 14.974 «+» · 51 h de escucha (desde el 22 dic) · 1.885 corazones de artista (100 cuentas) · 423 de sello · 29 de evento · 8 de Parkineo · 79 mixes guardados.

**Línea de tiempo (mismo corte, 21:05).** Ha ido a más. Escuchas: ~500/semana en julio → 2.500–5.000 en oct–nov → 6.164 en la semana del 21 dic (máximo). «+»: menos de 250/semana en verano → 4.156 en noviembre → 4.649 en diciembre. Valle del 1–20 dic (~2.600 escuchas y ~450 «+» por semana). El tiempo no tiene serie antes del 22 dic. La semana del 28 dic, a esa hora, iba incompleta: 2.890 escuchas, 1.110 «+», 20 h. El 30 lleva 1.686 escuchas y 365 «+». Desde el corte de las 16:06: +987 escuchas, +109 «+», +4 h.

**Concurso (corte 30 dic, 21:05).** El salto largo (julio→noviembre) es anterior al concurso (primera nota el 19 dic). El 19–20, con la votación ya abierta, las escuchas del catálogo siguen bajas (611 en dos días). Desde el 21: 9.106 escuchas, 3.541 «+», 51 h. Quien ha puntuado el concurso aporta 2.764 escuchas (30 %), 1.337 «+» (38 %) y 21,9 h (43 %). El resto oye y guarda sin puntuar. Las escuchas de Parkineo van en `parkineo_play_events` (481 desde el 21) y no entran en las 9.106 del catálogo.

**GA4 (corte 30 dic 2026, ~21:11, propiedad Optimal Breaks).** Solo cuenta a quien aceptó cookies de analítica. Mide visitas y tiempo en página, no escuchas ni «+». El tiempo medio de interacción de GA no es `user_listen_days`. Octubre y noviembre se quedan en el corte de las 16:18: octubre 1.554 usuarios / 11.212 vistas / 3 min 50 s; noviembre 1.104 / 8.429 / 3 min 57 s. Diciembre (1–30, releído a las 21:11): 1.423 usuarios activos, 1.296 nuevos, 11.313 vistas, 2.199 sesiones con interacción, 1,55 por usuario, 62,3 %, 3 min 46 s. A las 16:18 diciembre iba en 1.393 usuarios y 11.073 vistas. Octubre sigue siendo el máximo de visitas; diciembre recupera noviembre y no lo supera. En producto, las escuchas de diciembre (17.003 a las 21:05) sí pasan a octubre (13.809). España 1.051 usuarios (74 %). Páginas: `/es` 997 vistas (275 usuarios), `/es/charts` 993 (202), `/es/parkineo/concurso` 934 (164 usuarios, 3 min 02 s), `/es/topalltimes` 395, `/es/votatus20` 386 (122), `/es/login` 316 (175; en noviembre, 128). El 30, hasta las 21:10: 104 usuarios, 78 nuevos, 688 vistas, 3 min 59 s; el concurso va primero (110 vistas, 26 usuarios). `/es/administrator` en diciembre: 289 vistas de 5 usuarios, 1 h 20 min (a las 16:18 eran 285): es el panel, no el público. El 30 lleva 17 vistas de panel de 2 usuarios; el corte de hits se subió a las 16:22. En los últimos 30 minutos no hay ninguna página de `/administrator` en tiempo real. Desde el 30 dic 2026 GA4 no recibe hits nuevos de `/[lang]/administrator` (`ga-disable-<id>`; ya en producción). Las filas históricas no se borran. GA4 marca el 21 dic: usuarios de España +101 (esperado 29) y 45 usuarios nuevos en la página del concurso.

**ES:** Misma información; términos UI en inglés/español según diccionario del sitio.

---

## Page layout (post-refactor, April 2026)

Originally "My Breaks" was a single page at `/[lang]/dashboard` with in-page tabs. It was split into an **overview page** plus one dedicated route per section so each feature can grow without the page becoming a monster:

| Route | What it shows |
|-------|----------------|
| `/[lang]/dashboard` | Overview cards + **Breakbeat DNA** analysis + recent activity |
| `/[lang]/mi-cuenta/favoritos` | Favorite artists, labels and events |
| `/[lang]/mi-cuenta/vistos-en-vivo` | Artist sightings (seen live) |
| `/[lang]/mi-cuenta/eventos` | Event attendance + favorite events |
| `/[lang]/mi-cuenta/resenas` | Reviews: sightings + event ratings combined |
| `/[lang]/mi-cuenta/mixes` | Saved mixes |
| `/[lang]/mi-cuenta/tracks` | **My Tracks** (see dedicated section below) |
| `/[lang]/mi-cuenta/almas-gemelas` | **Soulmates** — top 10 users with highest affinity + recommendations (see *Soulmates* section below) |
| `/[lang]/mi-cuenta/perfil` | Profile editing, sign-out, **privacy toggle** for Soulmates / Community Top |
| `/[lang]/u/<userId>/tracks` | Public, read-only version of another user's My Tracks (shareable URL) |

Legacy `/[lang]/dashboard?tab=xxx` URLs redirect to the new ones via `DashboardLegacyRedirect`.

The shared shell lives in `src/components/user/UserSectionShell.tsx`; each section is one component in `src/components/user/*Section.tsx`.

---

## Product policy: who gets 1–5 stars?

**Only experiences you can physically go to** — things that happen in real life:

| Stars? | Entity | Why |
|--------|--------|-----|
| **Yes** | **Artists** | "I saw this DJ / act **live**" (`artist_sightings`). |
| **Yes** | **Events** | "I **went to** this party / festival / club night" (`event_ratings`). |

**No star ratings** (bookmark / save only): **labels**, **mixes**, **blog posts**, **scenes**, **chart tracks**. Favorites and saves stay **binary** (heart / save / +) — no numeric score.

---

## Summary table

| Action | Stars? | Where in UI | Table(s) | Notes |
|--------|--------|-------------|----------|--------|
| **Favorite artist** | No | Heart on artist page; Favorites section | `favorite_artists` | Drives "fan" aggregate via `FanCounter` |
| **Favorite label** | No | Heart on label page | `favorite_labels` | "Followers" count |
| **Favorite event** | No | Heart on event cards/pages | `favorite_events` | |
| **Save mix** | No | Save on mixes | `saved_mixes` | "Saves" count |
| **Save chart track** | No | "+" button (`SaveTrackButton`) | `saved_chart_tracks` (**migration 053** + **054**) | New Releases, Archive Picks, and the **Beatport Top 10** on artist/label profiles. Old 40 Breaks saves (`track_source = chart`) still count; that list is not public. See below |
| **Seen live (artist)** | **Yes — 1–5** + optional text | **SEEN LIVE** on artist page (`SeenLiveButton`) | `artist_sightings` | Date, venue, city, country, event name, rating, notes |
| **Event status** | No (state machine) | Event page: wishlist / going / attended | `event_attendance` | Toggles only; "interested" style counts for events |
| **Rate + review event** | **Yes — 1–5** + optional review | Event page: `EventReviewButton` (RATE / VALORAR) | `event_ratings` (migration **`032_event_ratings_attendance_fields.sql`**) | Dashboard Reviews + Events |
| **Breakbeat profile** | N/A | Dashboard Overview (generate) | `breakbeat_profiles` (**064** RLS) | Private per user. Unlock needs enough favorites **and** saved tracks. See *Breakbeat DNA* below. |

---

## Breakbeat DNA (`breakbeat_profiles`)

Generated taste analysis shown on **`/[lang]/dashboard`** (`BreakbeatDNA` inside `OverviewSection`). One row per user (`UNIQUE (user_id)`). **Not** part of Soulmates, Community Top, or the public `/u/<id>/tracks` page — those use `saved_chart_tracks` / `profiles.is_tracks_public`. The DNA text stays **private**.

### Unlock

The UI requires a minimum of **3** combined inputs (favorite artists + labels + events + saved mixes + saved chart tracks + attendance keys) before “generate” is enabled. The API stores an `input_hash` of those catalog IDs; the dashboard **Regenerar** always POSTs again (it does not skip on the same hash).

### What actually feeds the text

The dashboard **Crate** board (`CrateFromSaves` in `OverviewSection`) is live from `saved_chart_tracks` snapshots: most-saved artists, labels, and countries (country via catalogue credit match). It does not wait for Regenerar. The first overview card is the saved-track count and links to `/mi-cuenta/tracks`.

The text has to hold four layers at once. Favourites (artist/label fichas) still supply subgenres, countries and scene hints. **Mis Tracks** supply the crate: count, save pace, recurring artists/labels, the cited-track sample, and — when a credit matches a catalogue ficha — a second style centre the prompt must compare with the favourites. **Live** is `event_attendance` split by status (`attended` / `attending` / `wishlist`) and event type, plus `artist_sightings`. A favourited event is not attendance; zero attended festivals means a home listener. **Listening** is this account’s rows in `track_play_events` and `mix_play_events` (`user_id`), read with the service role because those tables have no user SELECT policy. Cadence is `none` / `dormant` (last play &gt; 60 days) / `occasional` / `regular` / `habitual`. The facts are pre-written into `stats.behavior` (`*_reading_es` / `*_reading_en`); the model must weave them in and must not contradict a zero. Anonymous plays (`user_id` null) do not count.

**Mis Tracks** hydration is unchanged: all four sources (`chart` | `featured` | `vinyl` | `beatport_top`), paginate past PostgREST’s 1000-row default, and **chunk `.in('id', …)`** (`selectByIds` in `src/lib/supabase-admin.ts`, 200 ids). A single `.in()` of hundreds of New Release UUIDs fails silently and the DNA falls back to favorites plus a handful of weekly-top rows. `beatport_top` has no live table: use the embedded `snapshot`. The prompt sample is recency-first and mixed by source (not the first 10 `chart` rows). Indexes for the listening read: migration **`085_play_events_user_created.sql`**. Implementation: `src/app/api/breakbeat-profile/route.ts`.

### Table

The table existed in production before it had a repo migration. **`064_breakbeat_profiles_rls.sql`** is idempotent (`CREATE TABLE IF NOT EXISTS`) so new environments get the same shape, then enables RLS.

```
breakbeat_profiles (
  id UUID PK,
  user_id UUID → profiles(id) ON DELETE CASCADE, UNIQUE,
  created_at / updated_at TIMESTAMPTZ,
  analysis_text_en / analysis_text_es TEXT,
  archetype_en / archetype_es TEXT,
  stats JSONB,                 -- styles, countries, eras, samples, saved-track tallies, …
  input_hash TEXT,
  generated_by TEXT CHECK IN ('rules', 'openai', 'manual')
)
```

Trigger `breakbeat_profiles_updated_at` uses `public.update_updated_at()` (same helper as `profiles`).

### RLS and grants (migration **064**)

Supabase advisors flagged the table as **exposed in `public` with RLS off**. With default PostgREST grants, `anon` and `authenticated` could read/modify **every** row.

| Role | Access |
|------|--------|
| **`anon`** | **None** (`REVOKE ALL`). No public-read policy — DNA is not a public profile. |
| **`authenticated`** | SELECT / INSERT / UPDATE / DELETE **own row only**: `(SELECT auth.uid()) = user_id`. No `TRUNCATE` / `REFERENCES` / `TRIGGER` (TRUNCATE is not filtered by RLS). |
| **`service_role`** | Bypasses RLS (admin/scripts). Not used by the DNA generate path. |

Policies are `TO authenticated` so a logged-out client cannot match them even if a grant slipped back.

**Do not** turn RLS off again, and **do not** add `USING (true)` for SELECT unless product explicitly makes DNA public.

### App paths (JWT, not service role)

Both writes use the **user session** (anon/publishable key + cookies). RLS must allow INSERT + UPDATE for upsert (`onConflict: 'user_id'`).

1. **`POST /api/breakbeat-profile`** — `createServerClient` with the user JWT; computes stats from favorites / attendance / mixes / saved tracks; optional OpenAI (`OPENAI_MODEL_PROFILE` / `OPENAI_MODEL`, fallback `OPENAI_MODEL_PROFILE_FALLBACK` or `gpt-4o`); upserts the row.
2. **`useBreakbeatProfile()`** (`src/hooks/useUserData.ts`) — SELECT own row; after generate, client **upserts again** from the JSON response (`save`).

Types: `BreakbeatProfileRow` / `BreakbeatProfileStats` in `src/types/database.ts`.

---

## My Tracks — saved chart tracks

### Database

**Migrations:** `supabase/migrations/053_saved_chart_tracks.sql` and `supabase/migrations/054_saved_chart_tracks_beatport_top.sql`.

Polymorphic table — one row per (user, track source, track id):

```
saved_chart_tracks (
  id UUID PK,
  user_id UUID → profiles(id) ON DELETE CASCADE,
  track_source TEXT CHECK IN ('chart','featured','vinyl','beatport_top'),
  track_id TEXT,             -- 053 → UUID; 054 → TEXT (to fit beatport_top ids)
  canonical_url TEXT NULL,   -- 054 — normalized canonical URL (Beatport / Bandcamp / YouTube / Discogs)
  snapshot JSONB NULL,       -- 054 — embedded metadata for rows with no source table (e.g. beatport_top)
  created_at TIMESTAMPTZ,
  UNIQUE (user_id, track_source, track_id)
)
```

**Immutable catalogue IDs:** `track_id` is the live row UUID (`chart_tracks` / `chart_featured_tracks` / `chart_vinyl_tracks`). Weekly upserts **must UPDATE that row**, never delete+insert the same song (that minted new UUIDs and orphaned “+” saves — vinyl, 2026, when matching was title+artists). Match keys: Beatport URL (40 Breaks), `link_url` (New Releases), **YouTube video id** (vinyl; not Discogs). New UUID only for a track that is not already in the edition. The “+” always writes `canonical_url` + `snapshot` so My Tracks still renders if a pick is later removed from the week. Rebind URL-bearing orphans: `node scripts/saved-tracks-rebind.mjs`. Rule: `.cursor/rules/charts-ids-inmutables-saves.mdc`.

Migration **054** also **back-fills `canonical_url`** for every pre-existing save by joining each row against its source table (`chart_tracks.beatport_url`, `chart_featured_tracks.link_url`, `chart_vinyl_tracks.youtube_url`). This is what allows the cross-source "already saved" detection to work for rows saved **before** the migration.

RLS keeps each user's rows private (SELECT / INSERT / DELETE). The shared read endpoint (`/api/public/user-tracks`) bypasses RLS via the **service-role** Supabase client; the payload is read-only.

### Canonical grouping (song = Beatport URL = Bandcamp URL = **YouTube video**)

A track can physically exist as **several rows in several tables** (same song promoted as a "New Release" one week and then hitting the "40 Breaks Vitales" top 40 another week). It can also appear as several rows in the **same** table (same song in multiple weekly editions of *40 Breaks Vitales*).

To the user it's a single song. The canonical key used both in `ChartView.tsx` (`canonicalGroups`) and in `TracksSection.tsx` (dedupe on `/mi-cuenta/tracks`) is:

| Source | Canonical key |
|--------|---------------|
| `chart` (40 Breaks Vitales) | Normalized `beatport_url` (`host + pathname`, no querystring) |
| `featured` (New Releases) | Normalized `link_url` (Beatport/Bandcamp) |
| `vinyl` (archivo YouTube) | **YouTube video ID** (`yt:<id>`, extracted with `extractYouTubeId`) — **NOT** `discogs_url`, because a Discogs release typically contains several songs (A1/A2/B1…) and every song is its own row. Grouping by `discogs_url` would collapse distinct songs and cause the button to treat them as one. |
| `beatport_top` (artist / label Top 10) | Normalized `beatport_url` (stored as `canonical_url` + `snapshot` in the saved row itself — no source table). |

Fallback when URL/ID is missing: `nm:<title>|<mix>|<artists csv>` (all lowercased).

Why this matters: the SAVE button uses the canonical group to decide "is this saved?" (`isAnySavedRefs`) and on toggle it either **inserts one row** (the currently visible one) or **deletes every row in the group** via a single batched query. A bad key either:

- **Merges distinct songs** → saving A deletes B that was saved earlier (reported bug: *"adding more than 3 YouTubes and the last one disappears"*).
- **Leaves the group fragmented** → saving a track in "40 Breaks" does not mark it as saved when it also appears as "New Release".

### Hook: `useSavedChartTracks()` (`src/hooks/useUserData.ts`)

Module-level **shared store** (`savedChartTracksCache` + listener set) — every mount of the hook across the app reads/writes the same in-memory state so that clicking a "+" button on one row instantly repaints **every other row** that represents the same song (tracks often repeat across chart weeks on the same page).

Exported API:

- `saved` (array of `{track_source, track_id, canonical_url, snapshot, created_at}`)
- `isSaved(source, id)` — single row
- `isSavedByUrl(url)` — **URL-based cross-source check** (used by the Beatport Top 10 "+" on artist/label pages to light up when the same song is already saved from a chart, and vice-versa).
- `isAnySaved(source, ids)` — same-source group (legacy)
- `isAnySavedRefs(refs)` — cross-source group using `{source,id}` refs
- `toggle(source, id, canonicalUrl?)` — basic insert/delete; `canonicalUrl` is stored on insert.
- `toggleGroup(source, primaryId, groupIds)` — same-source batch
- `toggleGroupRefs(primary, refs, canonicalUrl?)` — cross-source batch (current default)
- `toggleByUrl(url, { trackId?, snapshot? })` — **URL-based toggle**. If any row already matches by canonical URL it deletes them all; otherwise inserts a `beatport_top` row with `canonical_url = url`, `track_id = trackId || normalized url` and the supplied `snapshot`. Used by the Beatport Top 10 button and by any "+" click that was only green because of a cross-source URL match (not a direct id hit).
- `refetch()`

### UI components

- **`SaveTrackButton`** (`src/components/SaveTrackButton.tsx`) — the "+" / ✓ pill. Two modes:
  - **Ref mode** (charts / featured / vinyl): `source`, `trackId`, `relatedRefs` (polymorphic, preferred) or `relatedIds` (same-source legacy). Optional `canonicalUrl` prop so the button also lights up when the same song is saved from another source purely by URL.
  - **URL mode** (Beatport Top 10 on artist/label pages): `externalUrl`, `externalTrackId` (numeric Beatport id), `snapshot` (title, artists, label, artwork, bpm, key, sample_url, origin…). Uses `toggleByUrl` so the save is stored as a `beatport_top` row with the snapshot embedded.
  - Shows a sign-up modal when the viewer is not logged in.
  - **Also rendered inside the global player** (`MiniPreviewBar` in `DeckAudioProvider`) for the track currently playing. Each `PreviewTrack` carries a `save: PreviewSaveData` payload (same discriminated union: `mode: 'ref'` / `mode: 'url'`) populated by the queue producers (`ChartView`, `TracksSection`, `BeatportTopTracks`, `CommunityMonthlyTop`) so the in-bar button shares the exact same `canonicalUrl`, `relatedRefs` and `snapshot` as the row that started the queue. Lets the user add/remove the song that is currently sounding without having to scroll back to its row.
- **`BeatportTopTracks`** (`src/components/BeatportTopTracks.tsx`) — renders a `SaveTrackButton` in URL mode on every row of the artist/label Top 10 accordion. Snapshot includes an `origin` object (`{kind: 'artist'|'label', id, slug, name}`) so My Tracks can later show where the song came from. The same `save` payload is attached to each `PreviewTrack` so the player's in-bar button operates on the exact same Beatport URL.
- **`TracksSection`** (`src/components/user/TracksSection.tsx`) — lives at `/mi-cuenta/tracks` and also powers `/u/<user>/tracks` via the `publicPayload` prop. Hydrates `beatport_top` rows directly from their embedded `snapshot` (no source-table JOIN needed). Features: sorting by artist / title / release date / added date; "Play all" + "Shuffle" for audio-only tracks; filter by **actual playback source** (Beatport / Bandcamp / YouTube) multi-select; seekable progress bar + prev/next; cross-source dedupe; COPY URL button to share your list. `toPreviewTrack` mirrors the per-row save logic (URL mode for shared-list `beatport_top` entries, ref mode with `relatedRefs` on the owner's list) so the in-bar `SaveTrackButton` operates on the same record the row would.
- **`TrackShareButton`** (`src/components/TrackShareButton.tsx`) — small 🔗 icon rendered **per row** on every surface that lists songs: `ChartView` (New Releases and archive), `TracksSection` (own list + `/u/<user>/tracks` public list) and `BeatportTopTracks` (artist + label Top 10). Prioritises `navigator.share` on mobile and falls back to `clipboard.writeText` with a ✓ confirmation. Helpers live in `src/lib/share-track.ts` (`buildTrackSharePath`, `buildBeatportSharePath`, `parsePlayParam`).

### Track-level deep-linking (share → tap-to-play on Optimal Breaks)

Problem this solves: sharing a song via Beatport / Bandcamp links sends the receiver **off** the site. The goal is that every shared song opens inside Optimal Breaks with the **"TAP TO PLAY" modal** armed on the exact track — one tap and it plays (product rule, Sep 2026: shared links never autoplay; see below).

Single URL scheme per source:

| Source | Shared URL | Destination component |
|--------|-----------|------------------------|
| `chart` (old 40 Breaks saves) | `/[lang]/charts?week=<YYYY-MM-DD>&play=chart:<uuid>` | The section is not listed. **`SharedTrackLanding`** is in the first HTML and plays that one track (`sectionKey` `shared-chart-<id>`, counter stays `1 / 1`). There is no public row to scroll to |
| `featured` (New Releases or digital archive) | `/[lang]/charts?week=<YYYY-MM-DD>&play=featured:<uuid>` | **`SharedTrackLanding`** in the first HTML. `ChartView` then opens the week or archive year, scrolls to the row, and **extends** the queue from `1 / 1` to `N / total` without restarting audio |
| `vinyl` (YouTube archive) | `/[lang]/charts?play=vinyl:<uuid>` (not emitted by the public 🔗 button; deep-links and admin still hit it) | **`SharedTrackLanding`** status `video`: the YouTube iframe plays inside the dialog. `ChartView` opens the year and scrolls to `chart-vinyl-row-<id>` |
| `beatport_top` (artist / label Top 10) | `/[lang]/<artists\|labels>/<slug>?play=beatport:<beatportId>` | `BeatportTopTracks` expands the Top 10 accordion on that profile, scrolls to the row and arms **`TapToPlayOverlay`** (`pendingTapPlay`); the tap calls `playPreviewQueue`. This path does **not** use `SharedTrackLanding` |

`parsePlayParam` is defensive: accepts `1` (legacy autoplay flag from ⌘K), `chart:<uuid>`, `featured:<uuid>`, `beatport:<digits>`, `vinyl:<uuid>`; anything else returns `null` and the page renders normally.

The **admin users drawer** (`/[lang]/administrator/users` → click a Tracks count) uses this **same** URL scheme. A `beatport_top` save must open the artist/label ficha with `?play=beatport:<id>` (expand Top 10, scroll, highlight, tap-to-play modal) — **never** `canonical_url` / Beatport. Helpers: `buildBeatportTopInternalPath`, `resolveBeatportPlayId`, `beatportShareOriginFromSnapshot` in `src/lib/share-track.ts`. Origin comes from `snapshot.origin` (`kind` + `slug`); if an old save has `origin.id` but no slug, `GET /api/admin/users/[id]/engagement` resolves it. If the track has dropped out of that ficha’s current Top 10, the page still opens and the track is **rescued** so the link never goes mute (see below).

**Server-side OG overrides.** The same `?play=<source>:<id>` is consumed by `generateMetadata`:

- `/[lang]/charts/page.tsx` → queries the `chart_tracks` / `chart_featured_tracks` row to build OG title `"Title (Mix) — Artists"`, description `"Listen to this track on Optimal Breaks · Label · Year"`, `og:image = artwork_url`.
- `/[lang]/artists/[slug]/page.tsx` and `/[lang]/labels/[slug]/page.tsx` → look up the track inside the cached `beatport_top_tracks` JSONB column and apply the same overrides (artwork, title, description) only when `?play=beatport:<id>` resolves; otherwise fall back to the default profile OG.

Net effect: when you paste the URL into WhatsApp / X / Signal, the preview shows the **track artwork and name** (not a generic chart / profile card), and clicking it lands on Optimal Breaks with the tap-to-play modal armed on that song — one tap plays it.

**Shared links: modal, never autoplay (product rule, Sep 2026).** Shared `?play=<source>:<id>` links do **not** attempt `audio.play()` on landing. The receiver's tap starts playback (a real gesture, so identical on desktop and mobile). On `/charts` the popup is **`SharedTrackLanding`**, painted by the server before the charts loader. On artist/label profiles it is still **`TapToPlayOverlay`** (`BeatportTopTracks`, `pendingTapPlay`). The old pattern ("attempt autoplay, show a modal when the browser rejects with `NotAllowedError`") never showed the modal on mobile: WebKit rejects the `pause()→src→play()` sequence with `AbortError` instead. Do **not** change the share URL formats — links already published on Instagram must keep working.

**Direct landing on `/charts` (28 Sep 2026).** `resolveSharedLanding` (`src/lib/shared-track-landing.ts`) runs in the charts page request via `createCachedSupabase` (revalidate 300, `PUBLIC_CHARTS_CACHE_TAG`). `SharedTrackLanding` is rendered **outside** the Suspense that streams the outline, so `role="dialog"` is in the first HTML and appears before «Cargando los charts» goes away.

- **`audio`** — same source order as ChartView: Bandcamp `link_url` → `/api/bandcamp-preview` (even with a null `sample_url`), else `full_audio_url` (button «ESCUCHARLO ENTERO»), else proxied `sample_url`. Button stays **CARGANDO…** / disabled until hydrate.
- **`video`** — vinyl with a YouTube id. Playback is the embed inside the dialog; the dialog does not auto-close.
- **`no_audio`** — row exists, no in-page source → store link. A Bandcamp listing with `link_url` is `audio`, not this.
- **`missing`** — unknown or unpublished id → «Este tema ya no está disponible.»
- **`null`** — bad `?play=` or a failed read. No server dialog; ChartView’s old deep-link runs.

`ChartView` gets `sharedLandingHandled`. It strips `?play=`, locates the week/year, scrolls, and registers the full bundle on `src/lib/shared-track-bus.ts`. If that single track is already in the engine, **`extendPreviewQueue`** swaps in the section bundle (the bar goes `1 / 1` → `N / total`; ⏭ plays the next row). That helper only changes queue, index and group: it must not `pause()`, replace `src`, call `play()`, or resume a track the listener already paused. Do not call `playPreviewQueue` or `stopPreview` from that effect. It must not set `pendingPlay` / the vinyl tap intent for that link, or a second «Toca para escuchar» stacks on top. Once the track has played, `SharedTrackLanding` sets `played` and does not come back on pause. `chart:` never joins a public section, so the queue stays one track. The tap goes through the gated hook (`primePreviewInGesture`) so iOS counts it as a gesture.

The layout `<main class="relative z-[1]">` traps any z-index inside it. The cookie banner is `z-[200]` **outside** that main, so a `z-[205]` dialog painted in the page was underneath it on a 375×667 first visit. After hydrate the landing **portals to `document.body`**. The SSR markup stays inline so the dialog is still in the first HTML. Do not remove the portal.

Verified locally (28 Sep 2026, `next start`, Acttax TLS inspection off): current-week exclusive (one track, counter stays `1 / 1`); a 120-track week and the 2025 archive expand the queue without cutting audio, including a tap made before the section request returns; `chart:` plays with no second dialog; vinyl mounts `youtube.com/embed/…&autoplay=1` inside the dialog and the year row is on screen; a zero UUID shows the unavailable copy; cookie banner at 375×667 no longer steals the play hit.

**`/charts` shared-track landing: SSR modal + in-gesture audio + queue extension without cutting (28 Sep 2026).** With `/charts` loading by sections, the shared modal on that page is no longer armed by `ChartView`: `charts/page.tsx` resolves `?play=` on the server (`src/lib/shared-track-landing.ts`) and renders **`SharedTrackLanding`** in the initial HTML, outside the charts `<Suspense>`. The tap primes the shared preview `<audio>` synchronously inside the click (`primePreviewInGesture`, `src/lib/audio-unlock.ts`) so the later engine `play()` is never classed as autoplay on iOS; when the engine loads, it adopts that element. When the week/year bundle lands, `ChartView` (and a fallback effect in the landing) calls the engine's **`extendPreviewQueue`**, which only swaps queue/index/group and preloads the next track — the `<audio>` is untouched, so the counter grows from `1 / 1` to `N / total` with no cut or restart, ⏮/⏭ and auto-advance cover the whole week, and a track the user paused before the list arrived stays paused. Once the track has played, the modal is dismissed for good (pausing later never re-opens it). The "cuts when the list loads" report was actually **`src/lib/audio-upstream.ts`**: a whole-request `AbortSignal.timeout(10 s)` aborted the sample body mid-stream on slow networks (`failed to pipe response` in the Vercel log); the timeout now covers headers only. Full walkthrough in `README.md` (*Shared-track landing on `/charts`*) and the `reproductor-exclusion-audio` rule.

**Shared links never go mute (rescue fallback, Sep 2026).** Beatport Top 10 lists rotate on every re-scrape, so an old `?play=beatport:<id>` link can point at a track no longer in the ficha's current JSONB. Product rule: **a link to a song that was on the site must keep playing.** Server side, `findBeatportTopFallbackTrack` (`src/lib/beatport-top-fallback.ts`) recovers the track from, in order: `chart_tracks` (40 Breaks), `chart_featured_tracks` (New Releases) — both via the cached public client — and finally **any user's `beatport_top` save snapshot** in `saved_chart_tracks` (service role; snapshots froze title/artists/artwork/sample at save time). The artist/label pages pass the recovered track to `<BeatportTopTracks fallbackTrack>`, which arms the same `TapToPlayOverlay` with a single-track queue (no extra row rendered, no scroll); the OG override in `generateMetadata` uses the same helper so WhatsApp previews keep showing the song. Only if all three sources miss does the ficha open without a modal.

**Autoplay fallback (⌘K flow only).** The global search deep-link (`#chart-row-<id>` + `?play=1`, an in-session gesture) still auto-starts. If the browser blocks it with `NotAllowedError`, `DeckAudioProvider` flips `previewBlocked: true` (exposed on **`DeckAudioContext`** / **`usePreviewAudio().previewBlocked`**) and renders its full-screen **`PreviewAutoplayOverlay`** — same "▶ TAP TO PLAY" card. One tap calls `togglePreview()` inside a gesture and the overlay self-dismisses (`previewBlocked` clears on successful play and on `stopPreview`). Any other play error (bad URL, CORS, etc.) does **not** trigger the overlay.

**Cover art in the overlay.** Do not use a raw `<img src={artworkUrl}>` for Beatport CDN URLs: `geo-media.beatport.com` often returns **403** when hotlinked from a third-party page `Referer`. The overlay uses **`next/image`** with `fill` + `sizes` so the browser requests **`/_next/image?url=…`** — the same pattern as `ChartView` row thumbnails and `BeatportTopTracks`. Allowed hostnames must stay in **`next.config.js`** → `images.remotePatterns`. If the image still fails, `onError` sets local state and shows a **♪** placeholder instead of the browser's broken-image icon. State resets when `artworkUrl` changes (next track in queue).

### Admin stats

`/[lang]/administrator/tracks` aggregates saves **across all users** and displays:

- Total saved rows; totals per source; distinct canonical tracks.
- Top tracks / labels / artists by save count (dedupe by canonical key so cross-source copies count once).

Source of truth: `src/app/api/admin/tracks/route.ts` + page at `src/app/[lang]/administrator/tracks/page.tsx`. Also summarised on the main admin dashboard (`/administrator`) as a stat card.

### Admin users (list + engagement drawer)

`/[lang]/administrator/users` is Auth + `profiles` (not a public page). Columns include role, editorial artist level, **Favorites / Mixes / Tracks** counts and last activity. Clicking a non-zero count opens **`AdminUserEngagementDrawer`** (`src/components/admin/AdminUserEngagementDrawer.tsx`) with lazy tabs. API: `GET /api/admin/users/[id]/engagement?type=favorites|mixes|tracks` (`src/app/api/admin/users/[id]/engagement/route.ts`).

**Row links stay on Optimal Breaks** (same `?play=` as share / player):

| Saved source | Click destination |
|--------------|-------------------|
| `chart` / `featured` (live) | `/[lang]/charts?week=<YYYY-MM-DD>&play=<chart\|featured>:<uuid>` |
| `vinyl` (live) | `/[lang]/charts?play=vinyl:<uuid>` |
| `beatport_top` | `/[lang]/<artists\|labels>/<slug>?play=beatport:<id>` from `snapshot.origin` + Beatport numeric id. **Never** open Beatport for this source. |
| Orphan chart/featured/vinyl without enough context | last resort: `canonical_url` (external) |

Engagement payload for tracks includes `origin: { kind, slug } | null` and `beatport_url` so the drawer can build the internal path without re-reading JSONB on the client.

**Search** (`GET /api/admin/users?search=`):

- Matches **email** (Auth `listUsers`), **display_name** and **username** (`profiles` `ilike`). Email is not a column on `profiles`; a name-only filter made the first table column unsearchable.
- `AdminTable` **debounces** 280 ms while typing; **clearing the box (or ×) applies immediately** so a slow in-flight filter cannot leave “4 rows” on screen with an empty field.
- The users page **ignores stale responses** (monotonic request seq) and surfaces load errors. Placeholder: “Buscar por email, nombre o usuario…”.

List API: `src/app/api/admin/users/route.ts`. Client: `src/app/[lang]/administrator/users/page.tsx`. Editorial mark UI on `/administrator/users/[id]` is unchanged (see *Three account levels* below).

---

## Guests cannot play (21 Dec 2026)

Without a session the site is browsable but nothing plays and nothing saves. Every play entry calls `guestPlaybackDenied()` (`src/lib/saves-gate.ts`) inside the click, before priming the `<audio>` or mounting an iframe; guests get `GuestPlayNotice` (`SavesGate.tsx`) with sign up / sign in and `?next=` back to the same page. The "+" guest modal also returns to the page. Shared links keep the "tap to listen" modal; the tap opens the notice. Not gated: the Spotify embed on `/channels` (Spotify's player) and the comic / section-guide videos.
## Saves gate: 20 saved tracks in the last 30 days (21 Dec 2026)

Full brief for follow-up work (Spanish): [`docs/VOTA_TUS_20.md`](./VOTA_TUS_20.md); vote counter and tiers: [`docs/VOTOS_GAMIFICACION.md`](./VOTOS_GAMIFICACION.md).

Rolling window. A signed-in account uses the site only while it has **≥ 20 rows in `saved_chart_tracks` with `created_at` in the last 30 days**. Below that, every page is shaded with a central banner pointing to **`/[lang]/votatus20`** (header still works). That page is the ballot box (since the evening of 21 Dec 2026): the whole published catalogue (`chart_featured_tracks` + `chart_vinyl_tracks`, 29,450 tracks), not the Top 100, because picking from the most voted kept piling votes onto the same songs. Random order fixed per account (`voteOrderKey`), batches of 50 with "load more", no artist twice in a batch (skipped while searching), no ranks or vote counts, without tracks the account already saved. Era, scene (country of the artist profile, else of the label) and format filters are all on by default; a search box matches artist, label or title. Exclusives and advance releases are plain rows there. Served by `GET /api/public/charts/section?kind=vote` (`loadVoteBatch`, slim index read by cursor, kept 5 min in the lambda). `/topalltimes` is unchanged. The contest vote API applies the same rule (`403 saves_required`); existing ratings keep counting. No exemptions. Launch numbers: 219 accounts, 50 with ≥ 20 saves ever, 12 with ≥ 20 in 30 days. Startup check: the 20th most recent save; if inside the window, the device stores the time it expires (`ob_saves_gate_open2:<uid>`), otherwise a HEAD count of the window. Fails open. Known gap: un-saving and re-saving refreshes `created_at`. **Self-votes do not count (22 Dec 2026):** for an account with a claimed profile (`artists.claimed_by`), a save on a track that credits it (artist, collab or remix) stays in My Tracks but does not count towards the 20. That day a claimed artist searched his own name in the ballot box and saved 19 of his tracks to open the site; four accounts were open only on self-votes and went back to locked (30 open accounts became 26). Claim only: editorial and family marks still count here, because the counter would reveal a mark the account does not know about. Own tracks still show in the ballot box; the bar says "Your own tracks don't count towards the 20". Decided by `loadOwnGateSaveIds` (`src/lib/artist-self-credit.ts`, live track credits, snapshot as fallback). Those accounts get their count from the server (`GET /api/vote-standing?gate=1`, asked again after each save) because the browser does not know each save's credits. The same deduction applies to the contest vote, the admin "Ult. 30" column and the big number in the "My Breaks" dropdown; tier and monthly goal are unchanged. Code: `src/lib/saves-gate.ts`, `src/components/SavesGate.tsx`, `useSavesGate` in `src/hooks/useUserData.ts`, `CommunityMonthlyTop` (`pickMode`). Follow-up counts after launch (votes since activation, accounts, self-votes): `docs/VOTA_TUS_20.md` (*Seguimiento tras el lanzamiento*).

**Vote counter and tier (21 Dec 2026).** The "My Breaks" dropdown opens with the account's saves in the window (progress bar to 20 if short), its tier among voters (**Top 5 / 25 / 50 / 75 %**) and how many more saves reach the next tier; a pill with the number sits next to the button. `GET /api/vote-standing` (session required). The base is **accounts with at least one save in the window**, not all accounts: at launch 46 of 219 voted, and against everyone a single save meant Top 25 %. Launch thresholds: Top 5 % ≥ 173, Top 25 % ≥ 20, Top 50 % ≥ 7, Top 75 % ≥ 2. Board read by cursor and cached 5 min per lambda; own count always fresh. Only the account's own numbers reach the client. **Daily cap (21 Dec 2026, evening):** the tier no longer ranks raw saves. Each Madrid day adds at most **5** to the tier score (`DAILY_CAP`), and admin accounts are left out of the base. That day four accounts held 60 % of the window's saves at one save per second, with 9 of 1,464 played first; a 350-save dump now scores 5, and un-saving and re-saving old tracks no longer lifts the tier. The big number and the gate still count every save. Thresholds with the cap: Top 5 % ≥ 42, Top 25 % ≥ 7, Top 50 % ≥ 5, Top 75 % ≥ 2. The dropdown says "5 votes a day count for your tier" and how many are left today. **Expiry notice:** in the last 7 days before the 20th most recent save leaves the window, the dropdown says "Without new votes you drop below 20 in N days", the pill turns yellow and the mobile avatar gets a yellow "!" (`dropInHours`). **Monthly goal:** the dropdown also shows six boxes and "voted on N of 6 days": distinct Madrid days with at least one save in the calendar month (`monthDays` / `monthGoal`, `MONTH_GOAL_DAYS`). One save counts the day. It promises no prize. A prize for consistency (one ticket per account) is drafted but not decided; Narciso left it for later. Never rank or reward raw save volume. Full notes: `docs/VOTOS_GAMIFICACION.md`.

**Top Users league (22 Dec 2026).** Standalone page **`/[lang]/topusers`** (`GET /api/top-users`, `src/lib/user-league.ts`, `src/components/TopUsersLeague.tsx`), linked from both the main nav and the "My Breaks" dropdown (tier chip and monthly goal stay in the dropdown). **Monthly since 22 Dec 2026 (evening):** the ranking covers the Madrid calendar month, closes on its last day and starts from zero on the 1st; there is one winner per month, first place, who gets a prize (tickets, T-shirts, a CD, a vinyl record; which prize is Narciso's call and is not stated on the site). At the top of the page a "Winner of the month" registry shows one frame per month with the winner's name; if that month has a prize cover, the square shows the prize (December 2026: the CD cover) instead of the initial, filtered by year (2026 only has December); from 1 Jan 2027 a named month also shows the total they won with. The month in play says "In play" and a finished month without a named winner says "To be announced". The winner is never named automatically: Narciso and the agent first review the closed table (`node scripts/top-users-winner.mjs status YYYY-MM`) and `/administrator/trampas`, then `node scripts/top-users-winner.mjs name YYYY-MM` (`--rank=N`, `--name="…"`, `--no-photo`; `unname` reverts) writes `winner_user_id`, `winner_name`, `winner_avatar_url` and `winner_named_at` on `user_league_months` (migration **`125_user_league_winner.sql`**). A winner whose public list is off appears as "Anonymous winner" without photo unless they authorise a name. The name, photo and winning total reach the browser; never the id or the email. December 2026 winner (named 1 Jan 2027, Narciso's sí): Deiv, total 4.32. Next to the registry, a yellow box announces the prize of the month in play when Narciso has named one (`LEAGUE_PRIZES` in `TopUsersLeague.tsx`, keyed by `YYYY-MM`); December 2026: a CD given by DJ Žaibas (article `/blog/dj-zaibas-virtual-ascent`). January 2027 (Narciso, 30 Dec 2026): the Andalusian Heart T-shirt given by Ceceo (`LEAGUE_PRIZES` key `2027-01`). From February on, no month prize is named. From 27 Dec 2026 the `#premios` block also lists upcoming prizes (`LEAGUE_UPCOMING_PRIZES`): a generated photo of DJ Karpin with the winner (he gave permission; if they ever meet, they can take a real one; the card says it is a joke and that they will try to make it real) and, until January is in play, the black Andalusian Heart T-shirt given by Ceceo. Karpin stays without a month until Narciso assigns one. First month: December 2026, whole month (`LEAGUE_FIRST_MONTH`). The final table of a finished month is stored once in `user_league_results` + `user_league_months` (migration **`124_user_league_months.sql`**, service role only) by the first request after the month changes (`closeMonthIfPending`); nothing is deleted, each month just reads its own days. Totals needed for a 10 scale with the days of the month (28–31). "Up to date" counts a play when the track had been out for at most 30 days on that day; Taste looks for a prior play up to 30 days before the month. The page has a "What do my points get me" block (`#premios`) next to "How to earn points". Ranking of active accounts (admin, collaborator and claimed-artist accounts excluded; editorial and family marks still compete) across 7 secret 0–10 facets combined into a weighted Total (from 27 Dec 2026: Votes 25%, Loyalty 20%, Time 15%, Sharing 15%, Listening 10%, Up to date 10%, Taste 5%; until then a simple average): Loyalty (distinct active days from `user_active_days` ∪ vote/play days), Votes (5/day cap), Listening (distinct tracks, 15/day cap), Time (`user_listen_days`, 60 min/day cap), Taste (share of votes played first, weighted up to 10 votes), Up to date (distinct tracks released in the last 30 days, 10/day cap), and Sharing (`share_events`, 2/day cap). The page shows those Total weights; each column's scale and daily cap stay unpublished. Migration **`123_user_league_data.sql`** adds the three service-role-only tables (`user_active_days`, `user_listen_days` + `add_user_listen_seconds` RPC, `share_events`, 400-day `pg_cron` retention) and discloses them in `/[lang]/privacy`. The table shows Top 15 (plus the user's own row below if ranked outside Top 15). Since 22 Dec 2026 (evening, Narciso's call) every visitor gets `rows` with the profile name (`display_name`, else `username`) of each Top 15 account whose `profiles.is_tracks_public` is on; an account with the toggle off, or with no name, is sent as an empty name and renders as `Anonymous user #N`. Scores of other accounts stay `?` and are never sent to a normal account. An admin or collaborator account does not compete, but its `rows` carry every name, the scores and a `hidden` flag for the rows everyone else sees as anonymous (never the id or the email). Collaborators got that same staff view on 27 Dec 2026 (Narciso's call). A claimed artist who is not a collaborator still sees question marks. The toggle text in My account › Profile › Privacy says so. Each column header has an `i` button that says what the column measures and how much it weighs in the Total, without the exact formula. Below the table, a "How to earn points" block (`#como-subir`) has one card per column (what it measures, how to score, its weight) plus the Total with the weighting and a short list of general notes; it says there is a daily cap, never how much. Board read by cursor and cached 5 min per lambda.
## Community Top (public, all-time)

**Campaign (26 Aug 2026):** registered users with few saves were emailed to use **My Tracks** (same `+`). Technique, design, SMTP: [`docs/GUIA_MAILS.md`](./GUIA_MAILS.md). Do not put community vote totals in that mail.

Public, on-demand ranking of every **"+" save** in **My Tracks** (`saved_chart_tracks`). One save = one click on `SaveTrackButton`. House: **`/[lang]/topoptimal`**, **one page with two tabs** (22 Dec 2026; a first version was a landing page with two buttons and Narciso rejected it: every extra click loses people). It opens on **Current** (rolling last **90** Madrid days, `days=90`) already loaded; **All-time** (since day one) swaps the view in place, with no navigation. The tab rewrites the URL with `history.replaceState`: Current = `/topoptimal`, All-time = **`/[lang]/topalltimes`** (published URL: opening it lands on the All-time tab). `/topactual` redirects to `/topoptimal`. The visible tab is read live; the other one is fetched in the background through the CDN (`cached=1`, 5 min), so the switch is instant and a visit does not run the count twice against the database. That background copy can be a few minutes behind. Do not bring back a page of buttons, and do not drop `cached=1` from the background fetch. Both tabs use the same sort: unique fans, then saves, then plays as tie-break. `/[lang]/charts` only keeps a teaser card that links to `/topoptimal`. Originally a monthly window; switched to an all-time accumulator after calendar months kept "drying up" the ranking once active users had emptied that month's catalogue into their lists. The 90-day chart is a **rolling** window, so it does not reset on the 1st. The slug `community-monthly` is preserved for compatibility — both the endpoint and the component file keep the historical name even though they no longer expose any monthly window.

- **Endpoint:** `GET /api/public/charts/community-monthly?limit=N` (default `limit` 40, max 100 — the public page requests **100**). No `month` parameter — the response is always the all-time aggregate. **`top_tracks`** and **`top_artists`** (top **50** by save credits) come from the **same** pass over the same rows.
- **Component:** `src/components/CommunityMonthlyTop.tsx`. Two blocks: **most-saved artists** then the track list. Heading / kicker stay **«Top 10 artistas»** (not renamed when the list expands). First view shows **10** rows; **Cargar más** reveals the rest (up to 50); **Ver menos** at the bottom collapses back to 10 and smooth-scrolls to `#community-top-artists`. Each row: save credits · unique fans · unique tracks. Track block: header, summary chip with `tracks · fans · saves`, "play all" of available previews and a `SaveTrackButton` per row. Each track in the play-all queue also carries its own `save` payload (URL mode for `beatport_top` primaries, ref mode for the rest) so the global `MiniPreviewBar` exposes the same "+/✓" button for whichever song is currently sounding.
- **Aggregation:** reads **every** row of `saved_chart_tracks` in **cursor pages** of 1000 (`fetchAllPagesByCursor`, `id > last`, serial; 11 Nov 2026, `2daf6b6c`), then re-sorts them by `created_at` with `id` as tie-break (`sortByCreatedAt`). The re-sort matters: when the same artist appears spelled two ways with the same length, the board keeps the spelling of the **first** save. Never go back to OFFSET pages fired in parallel: that pattern, on `/charts`, hung the Supabase API on 11 Nov 2026 (README *Supabase Data Cache*). Same read in the artist board of the profile pages (`community-top-artists.ts`). Verified in production before/after: 7,141 saves, 0 differences in 100 tracks and 150 artists. It then hydrates source metadata from `chart_tracks` / `chart_featured_tracks` / `chart_vinyl_tracks` (and from the embedded `snapshot` for `beatport_top` rows **and** for chart/featured/vinyl orphans), and groups by **canonical key** (same normalization as `/api/admin/tracks` and `useSavedChartTracks`). Track sort: **unique users first**, then total saves, then play count, then **most-recent save**, then alphabetical. Artist sort: save credits → unique users → unique tracks → name. **Remixer credits:** names in `artists[]` **plus** remixers parsed from `mix_name` / Beatport `remixers[]` (`src/lib/remixer-credits.ts`) each get one credit per save (deduped). *Original Mix* / *VIP Remix* / *Breakbeat Remix* do not invent a name. The **track** Top 100 is unchanged (still one row per song). UI (`ArtistNames` `mixName`) shows the remixer on `/topalltimes`, `/charts`, My Tracks and artist/label lists.
- **Hydration `.in()` must be chunked (`IN_CHUNK = 200`, same helper pattern as `/api/public/user-tracks`).** A single PostgREST `.in('id', featIds)` with hundreds of New Releases UUIDs (GET URL / payload limit) **drops metadata**. Saves **without `snapshot`** then look like orphans and are discarded — the public totals fall below the real `saved_chart_tracks` count (seen August 2026: ~968 rows in DB vs ~803 on `/topalltimes`; artist numbers such as Paket 17→15). **Do not** collapse those lookups back into one unchunked `.in()`. Check lookup errors (empty `data` + ignored `error` silently under-counts).
- **What counts / what does not:** `totals.saves` is the sum of hydratable rows (identity: Σ `save_count` == `totals.saves`). True orphans (source row gone **and** no snapshot / no remappable `canonical_url`) stay out of both the track list and the artist board — they cannot be rendered. Users with `profiles.is_tracks_public = false` are excluded. Migration `056_community_top_and_soulmates.sql` adds the `is_tracks_public` column (default `TRUE`) plus an `idx_sct_created` index (originally added for monthly windowing; still useful for the recency tie-break and any future filtering).
- **Self-credits (artist board, song Top 100, Soulmates):** see **Three account levels** below. If the account is **editorially marked**, **family-marked** or has an **approved claim**, a save of a track where **that credit name** appears does **not** add a vote to the **track** Top 100, does **not** add a credit to *that* name on the artist board, **and** does **not** enter *their* Jaccard set on Almas Gemelas. The save stays in **My Tracks**. Collaborator names on the same track still get the artist-board credit. Saves of **other** artists still count on the song chart and in Soulmates. Label marks do **not** remove the song vote. **Admin Awards** song categories still include the fichado «+» (editorial cut, not the public chart).

### Three account levels (normal / marked / claimed)

Product decision (agosto 2026): with a small save base, an artist can put themselves #1 on the artist board by saving their whole catalogue. Identity is **never** inferred from display name or email (an alias would dodge it; a fan named like an artist would be punished). The editor marks known accounts; a later **approved claim** is the same skip plus bookings.

| Level | How it happens | My Tracks | Track Top 100 | Artist board (own name) | Soulmates Jaccard | Bookings |
| --- | --- | --- | --- | --- | --- | --- |
| **1. Normal user** | Sign-up | Yes | Yes | Counts | All their saves | No |
| **2. Editorially marked** | Admin fichaje (`editorial_artist_marks`) | Yes | **Skip** when they are credited | **Skip** that credit name | **Skip** tracks where they are credited; other saves count | **No** (`claimed_by` untouched) |
| **3. Claimed** | Approved `artist_claims` → `artists.claimed_by` | Yes | **Skip** (same as 2) | **Skip** (same as 2) | **Skip** (same as 2) | **Can** open (`accepts_bookings`, default **false** until they toggle). Also sees **IG / R / F** on every track and set (15 Oct 2026). Top 100, New Releases week headers and blog stay admin-only. |

**If you mark first and they later claim:** they already had 2; claim adds 3.  
**If they claim with no prior mark:** approve → 2 + 3 in one step.  
**Revoke claim:** `claimed_by` / bookings go away; an editorial mark **stays** (phase 2 remains).

**Do not** write `claimed_by` to “fix the ranking”. That would treat them as verified for bookings RLS. The editorial table is a separate identity map: `user_id` + normalized credit key (`normalizeArtistKey`, e.g. `afghan headspin`, `gruv42`). A catalogue ficha (`artist_id`) is optional — the skip works without `/artists/<slug>`.

**Collabs and other artists:** the artist board stays ranked by **songs saved** (save credits), not by unique fans and not by a “1 credit per user per artist” cap. A marked/claimed account **does not** credit *their own* name. The same save **does** credit everyone else on the track — **including the remixer** — **unless** the editor also marked that account against the track’s **label** (`editorial_label_marks`). Example without a label mark: Afghan Headspin saves “Mamacita” (J-Break, Jan-B, Afghan Headspin) → **0** to Afghan Headspin, **+1** to J-Break and **+1** to Jan-B. With a label mark on **DIRTY KITCHEN RAVE**, that same save credits **nobody** on the artist board (My Tracks + track Top 100 unchanged). Saves of other labels still credit collaborators. Do **not** “fix” inflation by fichando the whole roster as artists, zeroing all of that account’s artist-board credits, or changing the sort to unique fans.

**What does not count as a fix**

- Matching name / username / email local-part automatically.
- Setting `is_tracks_public = false` (that also hides them from Soulmates and the rest of the community top).
- Deleting their “+” (they should still see the tracks in My Tracks).
- Auto-enabling `accepts_bookings` on claim approve (they opt in from Mi cuenta).
- Capping credits at 1 per `(user, artist)` or sorting the artist board by unique fans (the ranking is **songs saved**).
- Silencing a marked account’s votes for **other labels** (collaborators outside the fichado sello).

**Admin**

- List: `/[lang]/administrator/users` columns **Artista** — `—` / **Marcado** / **Reclamado** — and **Sello** — `—` / **Marcado**.
- Detail: `/[lang]/administrator/users/[id]` — add credit name (**Marcar artista (fase 2)**) or label name (**Marcar sello**). Claimed fichas listed read-only (bookings open/closed).
- API: `GET`/`PATCH /api/admin/users/[id]` with `editorial_artist_name` / `remove_editorial_artist_key` and `editorial_label_name` / `remove_editorial_label_key`.

**Implementation**

- Skip map: `src/lib/artist-self-credit.ts` (`loadSelfCreditSkipMap` = editorial rows + every `artists.claimed_by` name / `name_display` / slug). `isArtistSelfCreditSave` = that user is credited on the track (artists + remixer).
- Artist board: bump skip in `src/app/api/public/charts/community-monthly/route.ts` (live **and** Monday snapshots). Label skip: if `shouldSkipLabelSave`, **no** artist credits from that save.
- Artist ficha (9 Oct 2026): the same three numbers (`N saves · M fans · K tracks`) sit under the name on `/artists/[slug]`. `getCommunityArtistBoard` (`src/lib/community-top-artists.ts`) uses the same skips and is cached 5 minutes. It is not the star counter (`favorite_artists`).
- Song chart (6 Oct 2026): the same `isArtistSelfCreditSave` row is **left out** of the track aggregate. A save of someone else's track still counts. Label marks do **not** remove the song. The public response is CDN-cached (`s-maxage=300`, `stale-while-revalidate=900`). Admin Awards song categories still include the fichado «+».
- Soulmates (26 Aug 2026): same self-credit tracks omitted from **that user’s** Jaccard set in `src/app/api/breakbeat/soulmates/route.ts`. Not from everyone else’s sets. Recommendations use the same filtered sets. Label marks do **not** change Soulmates.
- Schema: `supabase/migrations/070_editorial_artist_marks.sql` + `071_editorial_label_marks.sql` + `081_editorial_family_marks.sql` — service-role only (no policies for `anon` / `authenticated`), same idea as `booking_sender_bans`.
- Bookings product stays in [`docs/GUIA_IMPLEMENTACION_BOOKINGS.md`](./GUIA_IMPLEMENTACION_BOOKINGS.md). Cursor rule: `.cursor/rules/topalltimes-auto-voto-artistas.mdc`.

### Artist profile opt-outs (no `/artists` ficha)

Some artists asked **not** to have a catalogue profile on Optimal Breaks. This is **not** a ban on their music — only on bios, portraits, `/artists/<slug>` and agent/bootstrap fichas.

| Name | Beatport artist id | Status |
| --- | --- | --- |
| **Vazteria X** (VAZTERIA X) | `227121` | Opt-out **Aug 2026**. Asked explicitly not to be part of the site. Ficha deleted. |

**Allowed (and keep as-is):** the **name on track credits** (40 Breaks, New Releases, vinyl, Beatport Top 10 of others), event line-ups, label strings, **«+» saves**, Community Top track list, remixer credits in charts.

**Forbidden:** recreate `artists` / `data/artists/vazteria-x.json`, portrait, `run agent` / `artist-json` / `stage_upsert_artist`, link to `/artists/vazteria-x`, blog/history/scene copy that profiles the person. Do **not** delete picks or rewrite chart history to hide the name.

**Implementation:** `ARTIST_PROFILE_VETO_SLUGS` in `scripts/lib/artist-upsert.mjs` blocks profile UPSERT; full rule: `.cursor/rules/artistas-opt-out-perfil.mdc`. Also listed under [README — Editorial vetoes](../README.md#editorial-vetoes-entities-not-to-create).

**Removed entirely (not an opt-out): ESSIGI, 22 Dec 2026.** Narciso identified ESSIGI (Beatport artist id `856905`) as a non-real artist whose music is AI-generated. The ficha `/artists/essigi`, its portrait and its 10 rows in `chart_featured_tracks` were deleted (all solo credits, label DistroKid), and his picks were removed from `data/charts/picks/`. `essigi` is in `ARTIST_PROFILE_VETO_SLUGS`. Do not re-add his tracks; discard them if they reach `/administrator/imports`. Nothing in the import filters them. The two «+» Gruv42 gave him on 2 Jun 2026 were left in place and still show in that account's My Tracks from the snapshot.

**Admin Mis Tracks audits (Sep 2026):** crossing editorial saves (`contacto@eskaladigital.com`) against artist names **without** a slug often ranks **Vazteria X** at the top (many «+» on their own releases). That is **expected** — it is **not** a signal to create a ficha. Exclude opt-out names from “missing profile” shortlists and bootstrap batches. Expand this table **only** after explicit editor confirmation.

**Snapshot 7 Oct 2026 — saves of Optimal Breaks only.** Account `contacto@eskaladigital.com` (`68c6457d-3141-4e13-a2be-73fdd76631de`, display **Optimal Breaks**). **1,465** «+». **641** distinct credit names (artists on the row plus remixer parsed from `mix_name`). **292** already resolve to an `artists` slug. **349** do not. Those 349 add up to **459** credits: one save that names two people without a ficha counts twice. This is his library, not the public board and not the «≥ 3 chart credits → bootstrap a ficha» rule.

Match the credit **as stored** before splitting. `Face & Book` is the ficha `face-book`; `Koma & Bones` is `koma-bones`. Splitting on `&` first turns both into four «missing» names. Only split a credit (`&` / `and` / `x` / `vs`) when `findArtistSlug` (`src/lib/artist-slug-map.ts`, `buildFullArtistSlugMap`) finds nothing for the whole comma-separated part. A credit that is only **Masterblaster** (2 «+») is the published ficha **Aquasky Vs Masterblaster** (`aquasky-vs-masterblaster`); the strings do not match, so it still shows up below.

**3 or more of his «+», no ficha** (do not create Vazteria X):

| Name | His «+» |
| --- | --- |
| Vazteria X | 12 (opt-out; songs stay, no profile) |
| Pumbass | 6 |
| Timonk | 6 |
| Bronka | 4 |
| Mouse D | 4 |
| Paul Bassrock | 4 |
| ANON808, Bass Invaderz, Blade (ESP), DA FISH, Dr Black Sheep, Drill Rocks, Entit-E, Flo Rida, MC Shureshock, Orelem, PERCYBASS, Psybreak, Solrac, Sporty-O, Sunsha, SVD KID, The Broken Rhythm | 3 each |

**Exactly 2:** -Urbano-, Alex Physalis, Aphex, Basstyler, Baymont Bross, Benny Page, Black Eyes (Esp), Blackdryft, Chopsoe, Country Culture, Darrison, DJ Deekline, DJ Goku, dj zuko, Dual Drop, Fiscal, Fruity Loops, Grizzloud, HornBeat, IOWLA, JFB, Kwerk, Lex Banger, LOOKATME!, MASER, Masterblaster, Miss Mants, Mr.Rabbeat, No Eat, PABLO LAZERS, PINGÜINO, Pok3r, Quest, RE-AB Productions, Ryxov, S&S, Si-Dog, StatiX (USA), STICK2BREAKS, Tom in Trouble, V.Aparicio, Vadim Shantor, Wallmaster, Xpyro, Yolanda Quartey, Zzeta.

**Exactly 1:** 280 names. Do not propose fichas from a single «+». Recompute against live saves before the next shortlist; do not treat this table as a queue.

### Editorial marks in production (ops)

How to mark: `/[lang]/administrator/users` → open the row → **Marcar artista (fase 2)** with the **credit name** as it appears on tracks (`Devis Hard`, not the email). That upserts `editorial_artist_marks` (`user_id` + `normalizeArtistKey`). Optional `artist_id` if `/artists/<slug>` exists. **Do not** write `claimed_by` or flip `accepts_bookings`.

**Marcar sello:** same page → **Marcar sello** with the label string as it appears on tracks (`DIRTY KITCHEN RAVE`). Upserts `editorial_label_marks`. Optional `label_id` if `/labels/<slug>` exists. Not an ownership claim — it is a conduct mark (owner, roster artist, or erratic dump).

Identity is **never** guessed from display name or email. Look the row up in Usuarios. Known email traps (do not invent the local-part):

| Wrong guess | Real email |
| --- | --- |
| `afganheadspin@…` | `afghanheadspin@gmail.com` |
| `gruv42ruv42@…` | `gruv42@me.com` |
| `ranniadj@…` | `aranniadj@gmail.com` |

Marks live in BD (25 Aug 2026). Add a row here when you fichas someone new.

**Direct link (22 Oct 2026).** Narciso linked `afghanheadspin@gmail.com` to `/artists/afghan-headspin` (`artists.claimed_by`) without a claim form, and set `profiles.role = collaborator`. The artist mark and the DIRTY KITCHEN RAVE label mark stay. `accepts_bookings` stays `false`. Same public stamp as any claimed collaborator (Godino). Do not repeat a direct `claimed_by` write unless he asks.

**Direct link (9 Dec 2026).** Narciso linked `zaibasdj@gmail.com` (display Dj žaibas, signed up the same evening) to `/artists/dj-zaibas` (`artists.claimed_by`). No claim form, no editorial mark, no label mark. `profiles.role` stays `user` (not collaborator). `accepts_bookings` stays `false`. The ficha shows verified; IG, R and F appear because of the claim. The public collaborator stamp does not.

**Claim (29 Dec 2026).** Narciso spoke with Anon; he wants the ficha. The team filed and approved `claim_existing` for `cruzvalle2017@gmail.com` on `/artists/anon808`. The editorial mark stays. `profiles.role` stays `user`. `accepts_bookings` stays `false`. The ficha shows **VERIFICADO**. The verified-profile mail went to that account (Cc editorial).

| Email | Credit name | `artist_key` | Slug | `user_id` |
| --- | --- | --- | --- | --- |
| `afghanheadspin@gmail.com` | Afghan Headspin | `afghan headspin` | `afghan-headspin` | `4df84b27-8162-493e-8bbd-67284b277513` |
| `gruv42@me.com` | Gruv42 | `gruv42` | `gruv42` | `535d437f-5641-42aa-8c0a-a939ded2f6c3` |
| `aranniadj@gmail.com` | Lady Arannia | `lady arannia` | `lady-arannia` | `18673d03-b462-4ddd-a56f-06a5f388c555` |
| `davisoto@hotmail.com` | Devis Hard | `devis hard` | `devis-hard` | `9b83800a-5a40-4cdd-9e3d-f4b1a61160af` |
| `jsrcortegana@hotmail.com` | Maxuka | `maxuka` | `maxuka` | `b4a12e54-3bb3-481e-93d1-f83ab72e081a` |
| `dfastbeats@gmail.com` | D-Fast Beats | `d fast beats` | `d-fast-beats` | `6983497d-d714-4bf8-89ef-d57f3b6fe0fb` |
| `kritycalsystem@gmail.com` | Kritycal System | `kritycal system` | `kritycal-system` | `0340589d-1bbb-463e-8bba-cdbe9c6d061e` |
| `kaosbeatproducer2@gmail.com` | Kaos Beat | `kaos beat` | `kaos-beat` | `f9977e86-c530-4e29-9ac7-931d952b35bb` |
| `djro73@gmail.com` | Ro73 | `ro73` | `ro73` | `b15202cd-547d-4abe-8523-7de09459c9ef` |
| `djruler@gmail.com` | Ruler | `ruler` | `ruler` | `86c3c29e-2c0a-42c7-9efe-db8003454719` |
| `filisoporte@gmail.com` | The Legends | `the legends` | `the-legends` | `75a6ca14-c30e-4269-8c4a-6619c10ed9ff` |
| `alkimista1974@gmail.com` | MacGroove | `macgroove` | `macgroove` | `2940e39a-bfea-4db1-966d-a46f68d938eb` |
| `djbrownie@gmail.com` | DJ Brownie | `dj brownie` | `dj-brownie` | `424a70e8-4db6-49b8-9c0a-92bf58d46f8e` |
| `heythisisbrad@gmail.com` | HEY! THIS IS BRAD | `hey this is brad` | `hey-this-is-brad` | `1b623ca0-c5bf-48f8-b2ce-99aff4bec527` |
| `danielgalvan31@gmail.com` | Basstyler | `basstyler` | `basstyler` | `f8e316ac-937b-4c1d-926e-a060f6a1c5c6` |
| `djmight@gmail.com` | Jormek | `jormek` | `jormek` | `1a00e90f-1db8-4825-980d-2d31ca532715` |
| `djguanxe@gmail.com` | Dj Guanxe | `dj guanxe` | `dj-guanxe` | `5da6579f-6367-4404-8e8b-9446e8afbc62` |
| `slug.fl@outlook.com` | SluG (FL) | `slug fl` | `slug-fl` | `c57e227f-20d0-4024-b0eb-7634fb6cc5d9` |
| `tonylizana@gmail.com` | Tony Lizana | `tony lizana` | `tony-lizana` | `48731eaa-c60c-44ae-a066-a41248b0da3a` |
| `doltbreaks@gmail.com` | DOLT | `dolt` | — | `4871a20b-300f-4a63-97b4-97f004b60c24` |
| `fl2breaks@gmail.com` | FL-2 | `fl 2` | `fl-2` | `cd1f2453-f319-487b-ae97-aae0a2e3de23` |
| `cruzvalle2017@gmail.com` | ANON808 | `anon808` | `anon808` | `a2625982-9b7b-4208-88d1-1cf221a3311d` |

**Family marks** (25 Sep 2026; song chart 6 Oct 2026). The account is not the artist. Mark it against the credit name of someone already marked or claimed. Those «+» do not bump *that* name on the artist board and do not raise that song on the track Top 100. Other credits on the same track still count on the artist board. My Tracks stays. No `claimed_by`, no bookings. List column **Familiar** = Marcado; **Artista** stays `—`.

| Email | Display | Related credit | `artist_key` | `user_id` |
| --- | --- | --- | --- | --- |
| `perezpedrosasamuel@gmail.com` | Samuel | D-Fast Beats | `d fast beats` | `3692e77a-62ac-464a-b23e-c22ea4193217` |
| `dannytenerife66@gmail.com` | Danitfc | Dj Guanxe | `dj guanxe` | `58ca7716-0ea2-47f7-a6d7-d5696c954d5b` |

**Audit — Devis Hard circle (22 Sep 2026).** Paqui signed up 22:56 and Suprime at 23:01 (Europe/Madrid). Each saved the same 21 tracks in under 30 seconds. 20 credit Devis Hard; *Feel This* (DJ Brownie, Kaleidoscope) does not. After the family mark those 20 no longer bump Devis Hard. Collab names on those tracks (Bass Invaderz, PhoenixRising, Jormek, The Push, Paket, AndrewFx, DJ Brownie, K5, SluG (FL), Bzrnt, Jiro, Montylla) still count. *Feel This* still credits DJ Brownie. My Tracks keeps all 21. From 6 Oct 2026 the public song chart drops a save that credits the marked name (the 20); *Feel This* stays on the song chart. **26 Nov 2026:** Narciso quitó las dos marcas. Paqui (20 de Devis Hard, biblioteca quieta en 21) y Suprime (30 de Devis Hard dentro de 1.331) vuelven a contar. No había otra marca.

**Label marks** (26 Aug 2026). Add a row when you fichas a account+label.

| Email | Label as on tracks | `label_key` | `user_id` |
| --- | --- | --- | --- |
| `afghanheadspin@gmail.com` | DIRTY KITCHEN RAVE | `dirty kitchen rave` | `4df84b27-8162-493e-8bbd-67284b277513` |
| `zynbreakrecords@gmail.com` | Zyn Records | `zyn records` | `1df93c89-12aa-40aa-ad46-4d8674dfb273` |

**How to read a row that is still high after a mark.** `20 saves · 3 fans · 18 tracks` is **not** that account’s library. The skip already dropped their self-credits. Remaining credits are **other** public users (`is_tracks_public`). With a small base, the editorial login (`contacto@eskaladigital.com`, display **Optimal Breaks**) often dominates. Do **not** treat a leftover #7 as a broken skip, and do **not** hide the list or cap credits to “fix” it.

**Audit — Afghan Headspin (25 Aug 2026).** First case: he saved his catalogue and sat #1. After the artist mark, **24** of his own «+» were skipped (Darkness, Mamacita, Ghost Mode, …). The board then showed **20 saves · 3 fans · 18 tracks**:

| Fan | Email | Role | Saves that still credit him |
| --- | --- | --- | --- |
| Optimal Breaks | `contacto@eskaladigital.com` | admin | **16** (Negative Spit, ACIDICA, Mamacita, JUMP, Need To Believe, Let It Be, ROMERO, Mind Control remix, Work It, Know How, Darkness VIP + original, Say Wannabe, Ghost Mode, ILL Behavior, Fly So High) |
| MestasDeejay | `mestasdeejay@gmail.com` | admin | **3** (Let It Be, My apocolypse, Wildcat) |
| jennie | `jenniev52@outlook.com` | user | **1** (Let It Be) |

16 + 3 + 1 = 20. Eighteen tracks because *Let It Be* is shared. His Mis Tracks and the **song** Top 100 still include his 24 saves.

**Audit — DKR dump (26 Aug 2026).** The same account had **107** public saves, **95** on DIRTY KITCHEN RAVE, injecting **132** artist-board credits (WeZ WhaTevR 18, J-Break 14, Kid Ellipsis 10, DJ Brownie 8, …). J-Break sat **#1** (35 saves, 14 from Afghan). After the label mark, those DKR saves credit nobody on the artist board. Collabs on **other** labels (Darkness / Raveart, Work It / Elektroshok, Fly So High / 13monkeys) still count.

**Who still lifts J-Break and Afghan Headspin (26 Aug 2026, after both marks).** Public saves only. With a small base the board is mostly an **editorial chart**: the Optimal Breaks login is the bulk. There is no anonymous fourth fan stuffing these two names. Do **not** treat leftover #1/#2 as a broken skip.

**J-Break — 26 credits · 4 fans** (9 Afghan DKR saves skipped)

| Fan | Email | Role | Saves | Notes |
| --- | --- | --- | ---: | --- |
| Optimal Breaks | `contacto@eskaladigital.com` | admin | **19** | DKR + Raveart + Elektroshok + Samay + Br8kn |
| Afghan Headspin | `afghanheadspin@gmail.com` | user (marked) | **5** | **Not** DKR: Darkness ×2 and ILL Behavior (Raveart), Work It (Elektroshok), Fly So High (13monkeys). Darkness is two source rows. |
| jennie | `jenniev52@outlook.com` | user | **1** | Break Me Down (DKR) |
| MestasDeejay | `mestasdeejay@gmail.com` | admin | **1** | Requiem (DKR) |

19 + 5 + 1 + 1 = 26. Without Optimal Breaks he would not sit at the top.

**Afghan Headspin — 21 credits · 3 fans** (11 self-credits + 13 DKR self-catalogue skipped; he does **not** credit himself)

| Fan | Email | Role | Saves |
| --- | --- | --- | ---: |
| Optimal Breaks | `contacto@eskaladigital.com` | admin | **17** |
| MestasDeejay | `mestasdeejay@gmail.com` | admin | **3** (Let It Be, My apocolypse, Wildcat) |
| jennie | `jenniev52@outlook.com` | user | **1** (Let It Be) |

17 + 3 + 1 = 21 (one more Optimal Breaks save than the 25 Aug snapshot of 16+3+1).

**Audit — Maxuka (29 Aug 2026).** `jsrcortegana@hotmail.com` (Jesus) signed up 28 Aug and saved **9** of his own titles the same night (Downbeat, Run again, Empire, Freedom, Late Night, My Life, Nine, 808 Bitches, Low Pressure). All nine credited Maxuka; Freedom also credits JN CRUZ (that collab still counts). Before the mark that dump put him at **#3** (26 saves · 4 fans · 17 tracks), behind Shade K (32) and J-Break (26 / 4 fans / 19 tracks). After the artist mark those **9** self-credits drop: **#11 · 17 saves · 3 fans · 15 tracks**. Empire and Low Pressure leave the unique-track count (only he had saved them). Remaining fans:

| Fan | Email | Role | Saves |
| --- | --- | --- | ---: |
| Optimal Breaks | `contacto@eskaladigital.com` | admin | **15** |
| MestasDeejay | `mestasdeejay@gmail.com` | admin | **1** (Nine) |
| jennie | `jenniev52@outlook.com` | user | **1** (Nine) |

15 + 1 + 1 = 17. Monday `previous_rank` was already **11** — he had not saved yet at the ISO Monday cutoff — so the #3 spike was only this week’s live board. My Tracks keeps his 9 saves. From 6 Oct 2026 those 9 also leave the public song chart. No label mark.

**Audit — D-Fast Beats (4 Sep 2026).** `dfastbeats@gmail.com` signed up 2 Sep. On 3 Sep he saved **49** tracks; **13** credit D-Fast Beats (his Beatport Top 10 + Reply, Slap It, Two Caps). Those 13 no longer bump *his* name on the artist board. Collabs still credit the other names (Danny Phr3ntic on No Focus; Dual Drop on Dark Lady). The rest of the list (Ed Solo, Afghan Headspin, Huda Hudia, Danny Phr3ntic, etc.) still counts in full. My Tracks keeps the 13. From 6 Oct 2026 those 13 also leave the public song chart. No label mark (only two DFBEATS RECORDS saves, both his own titles — not a roster dump). Pending `artist_claims` `request_new` left untouched: this is fase 2, not a claim.

**Audit — Samuel, familiar de D-Fast Beats (6 Oct 2026).** `perezpedrosasamuel@gmail.com` (display Samuel) signed up 2 Sep 13:04 UTC, about 90 minutes before the artist’s own account. On 3 Sep 19:16–19:20 UTC he saved **10/10** tracks that credit D-Fast Beats; all 10 are also in the artist’s library. Family mark only: those 10 no longer bump D-Fast Beats on the artist board. From 6 Oct 2026 the same saves also leave the public song Top 100. Collabs still count on the artist board (Danny Phr3ntic on *No Focus*, Dual Drop on *Dark Lady*). My Tracks keeps the 10. No `claimed_by`, no bookings, no label mark. Krognok (`tehlizuh@gmail.com`, 17 of 28 on D-Fast plus other artists) was reviewed the same day and **left unmarked**.

**Audit — Kaos Beat (12 Sep 2026).** `kaosbeatproducer2@gmail.com` signed up 12 Sep (`display_name` Kaos Beat). Catalog ficha `/artists/kaos-beat` already existed (`claimed_by` left null). One public save at mark time, snapshot empty — not a catalogue dump. Fase 2 only: no claim, no bookings, no label mark. Future «+» that credit Kaos Beat skip *his* name on the artist board and do not raise that song (6 Oct 2026). My Tracks stays.

**Audit — Ruler (6 Oct 2026).** `djruler@gmail.com` signed up 6 Oct 12:13 UTC (`display_name` Ruler). Catalog ficha `/artists/ruler` already existed (`name` RULER; credit on tracks is **Ruler**, e.g. *I Feel U* / Banana Club with 936). `claimed_by` left null, `accepts_bookings` left false. Zero saves at mark time — not a catalogue dump. No `artist_claims` row. Fase 2 only: no claim, no bookings, no label mark. Future «+» that credit Ruler skip *his* name on the artist board and do not raise that song (6 Oct 2026). My Tracks stays.

**Audit — The Legends (6 Oct 2026).** `filisoporte@gmail.com` signed up 5 Oct 18:36 UTC (`display_name` sergio — do not match by that name). Catalog ficha `/artists/the-legends` already existed. Credit on tracks is **The Legends** (e.g. *M.D.A* / 83, with Guau). `claimed_by` left null, `accepts_bookings` left false. Zero saves at mark time. No `artist_claims` row. Fase 2 only: no claim, no bookings, no label mark. Future «+» that credit The Legends skip *that* name on the artist board and do not raise that song (6 Oct 2026); collabs (Guau, etc.) still count on the artist board. My Tracks stays.

**Audit — MacGroove (9 Oct 2026).** `alkimista1974@gmail.com` (display MacGroove; do not guess the email from the name). Catalog ficha `/artists/macgroove` already existed (`claimed_by` left null, `accepts_bookings` left false). On 26 Aug he saved **4/4** of his own titles in two minutes, all on Br8kn: *FM Chaos*, *Fracture (PhoenixRising Remix)*, *Kali Rage*, *Void*. Fase 2 only: no claim, no bookings, no label mark. Those 4 no longer bump MacGroove on the artist board and do not raise those songs. My Tracks keeps them. Collabs on a future save still count on the artist board.

**Audit — DJ Brownie (22 Oct 2026).** `djbrownie@gmail.com` (display name empty; do not guess another email). Signed up the same day, 15:51 UTC. Catalog ficha `/artists/dj-brownie` already existed. Fase 2 only: `claimed_by` left null, `accepts_bookings` left false. His 19 saves all credit DJ Brownie. Those 19 stay in My Tracks and no longer bump DJ Brownie or raise those songs. A collab name on the same track still counts on the artist board.

**Audit — HEY! THIS IS BRAD (24 Oct 2026).** `heythisisbrad@gmail.com` (display Brad Cousins; do not guess the email from the name). Signed up the same day, 08:28 UTC. Catalog ficha `/artists/hey-this-is-brad` already existed. Fase 2 only: `claimed_by` left null, `accepts_bookings` left false. One save, *Dopamean*, credits him. It stays in My Tracks and no longer bumps HEY! THIS IS BRAD or raises that song. A collab name on the same track still counts on the artist board.

**Audit — Basstyler (30 Oct 2026).** `danielgalvan31@gmail.com` (display Basstyler). Signed up the same day, 15:02 UTC, and saved 70 tracks in three minutes, all crediting Basstyler. Catalog ficha `/artists/basstyler` already existed. Fase 2 only: `claimed_by` left null, `accepts_bookings` left false. Those 70 stay in My Tracks and no longer bump Basstyler or raise those songs. Collab names on the same tracks (Bad Legs 34, The Darrow Chem Syndicate 13, and the rest) still count on the artist board.

**Audit — Jormek (30 Oct 2026).** `djmight@gmail.com` (display Jormek). Signed up the same day, 15:00 UTC, and saved 11 tracks in one minute, all crediting Jormek. Catalog ficha `/artists/jormek` already existed. Fase 2 only: `claimed_by` left null, `accepts_bookings` left false. Those 11 stay in My Tracks and no longer bump Jormek or raise those songs. A collab name on the same track still counts on the artist board.

**Audit — Dj Guanxe (1 Nov 2026).** `djguanxe@gmail.com` (display Dj Guanxe). Signed up the same day, 10:50 UTC, and saved 8 tracks in five minutes, 7 crediting Dj Guanxe. The eighth, *Ready For The Bass*, credits SluG (FL) and DJ Brownie. Catalog ficha `/artists/dj-guanxe` already existed. Fase 2 only: `claimed_by` left null, `accepts_bookings` left false. The 7 stay in My Tracks and no longer bump Dj Guanxe or raise those songs. *Bigstyle* still credits AndrewFx. *Ready For The Bass* still counts in full. Anubis and AndrewFx stay unmarked; their Dj Guanxe saves still count.

### Periodic cheat-vote audit

Run this when the editor asks for a pass, or when a song sits at the top of `/topalltimes` on a cluster of new accounts. **Report. Do not ficha** until the editor says so. Identity is never inferred from `display_name`, username or email for the ranking. A name match is a hint in the report, not a mark.

After each pass, add a row here: marked (and in the tables above) or **left unmarked**, with the reason. The next pass should not reopen a left-unmarked row unless the library changed.

**Who counts.** Public saves only (`profiles.is_tracks_public`). Artists and label come from `saved_chart_tracks.snapshot`, and if that is empty from `chart_featured_tracks` / `chart_tracks` / `chart_vinyl_tracks`. Split credits the same way as the board (`splitArtistCreditsForRanking`: comma, then `&` / `and` / `x` / `vs`). Keys via `normalizeArtistKey`. One Beatport URL is one song even when one source lists a single name and another lists the collab (see *Trappin* below).

**Noise — do not flag.**

- **Karmic Waves** (`karmicwaves727@gmail.com`, ~2,000 saves). They are a large share of many artists because the base is small. Their own library is not concentrated on one name.
- Editorial logins: `contacto@eskaladigital.com` (Optimal Breaks) and `mestasdeejay@gmail.com`.
- Pairs already skipped: `editorial_artist_marks`, `editorial_family_marks`, `artists.claimed_by`.

**Signals.**

| Signal | Threshold used on 6 Oct 2026 | Reading |
| --- | --- | --- |
| Library concentration | Role `user`, library under ~150. Top artist ≥ 40% of saves and ≥ 5 credits, pair not already skipped. 100% of a small list is the loud case. | Samuel 10/10. Paqui/Suprime 20/21. |
| Burst | Many saves in under ~2 minutes, or the whole library the day they signed up. | Paqui 21 s, Suprime 28 s, same 21 tracks. |
| Clone | Two accounts share most track ids, signups hours or days apart, both piled on one already-marked name. | Samuel's 10 ⊂ Krognok ⊂ D-Fast's own list. |
| Label pile | One label ≥ ~45% of a small library and ≥ 8 saves, account not label-marked. | Afghan / DKR was 95/107. A fan of one label is not proof. |
| Name hint | `display_name` or the email local-part equals the credit. | Hint only. Never auto-ficha. |

A list that is ~60% one artist **and** has a real rest (other names, not a copy of the marked account's list) stays a maybe. Krognok (17/28 D-Fast, 11 others) and Mario (15/22 Devis, 7 others) were left unmarked for that reason.

**A fan is not a cheat (Narciso, 22 Dec 2026).** Someone who arrives because an artist recommended the site and saves 13 of that artist's tracks is a signup we owe to that artist. If the list has other names, or the account comes back and saves other people, it is a fan who stayed. Since 21 Dec 2026 the 20-save gate also pushes a new account to save 20 at once, and going to a favourite artist is the obvious way to do it: a first-day list piled on one or two names is expected. The clear cases are three: an artist voting himself; an artist voting himself from two accounts (Maxuka: the editorially marked account and the claimed one); a relative or a group that signs up together and all vote one name (Samuel, Danitfc). An account that saves only one artist and never comes back is suspicious, not proven: the pass reports it as a maybe. A claimed artist who votes himself to reach 20 gains nothing: those «+» do not count for the 20 or for the charts.

**What a mark does, from 6 Oct 2026.** Artist, claim or family: that «+» does not raise the song and does not credit that name. Other names on the track still credit on the artist board. My Tracks stays. A label mark still does not remove the song. Admin Awards song categories still count the fichado «+».

**Songs checked the same day.**

- ***Load it up*** (DJ Brownie, Devis Hard, Sound Perfect Breakz) was public **#1** with 10 fans. Devis Hard, Paqui and Suprime drop. **7** remain: Optimal Breaks, Karmic Waves, PabloCP, Mario, Antonio, Mestas, Pedro. *Bunker Buster* had 9, so *Load it up* leaves #1.
- ***Trappin*** (`https://www.beatport.com/track/trappin/28688529`, release **2026-05-13**, Br8kn). The chart row's artists are only **Paket**; six saves are **Paket, Devis Hard**. The Top can show Paket alone. 8 fans. The same three drop. **5** remain: Optimal Breaks, Karmic Waves, `jrabadanrutete@gmail.com`, Deiv, Pedro.

**Reviewed 6 Oct 2026 and left unmarked.**

| Account | Shape | Decision |
| --- | --- | --- |
| `tehlizuh@gmail.com` (Krognok) | Signed up 2 Sep 10:46 UTC, four hours before D-Fast's account. 17/28 credit D-Fast; 16 of those 17 are also in D-Fast's library. The other 11 are other artists (Ed Solo, Anuschka, Bad Legs…). | Leave. Not a cloned list. |
| `mariopisote@hotmail.com` (Mario) | Signed up 26 Sep, four days after Paqui. 15/22 credit Devis Hard; 9 of them in the first two minutes. Only 7 tracks overlap Paqui's list. The other 7 are other artists. Store composer credit on Br8kn releases (Qobuz) is **David Carrillo Osuna**, not Mario. Ficha `real_name` is null. The marked account is `davisoto@hotmail.com`. | Leave. Less blatant than Samuel or Paqui. |
| `alkimista1974@gmail.com` (MacGroove) | Display name is the credit. 4/4 own tracks, all Br8kn, in two minutes (26 Aug): *FM Chaos*, *Fracture*, *Kali Rage*, *Void*. | **Marked 9 Oct 2026** as artist (`macgroove`). Not a claim. |
| `jrabadanrutete@gmail.com` | No display name. Signed up 6 Sep and saved 19 tracks in six minutes. Email contains `rutete` and 3 tracks credit **Rutek**. 10 credit **Paket**. 13/19 are Br8kn (roster, not one artist). | Not marked. An artist mark on Rutek drops 3. A label mark on Br8kn drops 13. |
| `man_medina@hotmail.es` (Manu) | Signed up 30 Sep. 9/16 credit Yo Speed and 10/16 are label **83**, spread over a day. No name match. | Not marked. Open the user row before deciding artist vs label. |
| `antonioosuna32@hotmail.com` | 4/12 credit Devis Hard inside a three-minute mixed binge (29 Sep). Surname Osuna matches the composer credit above. | Not marked. |
| `pablocp82@gmail.com`, `deiv80@gmail.com`, `pedromilono@hotmail.com` | PabloCP has a long mixed list. Deiv and Pedro each saved one Devis/Paket track inside a varied list. | Organic. |

**Load it up, 21 Oct 2026.** The song is public **#1** with **11** votes. Devis Hard, Paqui and Suprime are already out of that 11. Narciso looked at the closest of the 11, Mario (`mariopisote@hotmail.com`): 14 of 22 credit Devis Hard, the Devis saves land a few seconds apart, and the other 8 are other artists. **Leave.** That rest is enough; he is not a family mark. With Mario unmarked, nobody else on this song is a mark. Antonio (`antonioosuna32@hotmail.com`) only shares the surname Osuna; the composer credit on file is **David Carrillo Osuna**, and the ficha `real_name` is still null. Rocío Osuna, Irina, Pedro, PabloCP, Isaías, Ricky B Mixin, Karmic Waves, Optimal Breaks and Mestas stay unmarked. Do not reopen these 11 for *Load it up* unless one library becomes a Devis-only list or a copy of Paqui's.

**22 Oct 2026, daytime pass.** New loud case, **not marked**: `djrueda@hotmail.es` (display HANKOOK) signed up 11:53 UTC and saved **9/9** tracks that credit Hankook (8 of them in 19 seconds at 15:22). Ficha `/artists/hankook` already exists. Same shape as DJ Brownie the same day. Waiting on the editor. Fernando (`fernandorapidote@hotmail.com`, 53 saves in six minutes, biggest name Devis Hard 10/53) and `j.manzano.carrasco@gmail.com` (display Jan-B, 45 saves, biggest name Destroyers 13/45, none of them Jan-B; label **83** is 20/45) stay under the Mario bar. Afghan Headspin's 43 saves that afternoon are 40 on DIRTY KITCHEN RAVE, already skipped. DJ Brownie was marked the same day.

**25 Oct 2026 pass** (saves since 22 Oct 18:00 UTC). One new case, **not marked**: `luis89carrasco@gmail.com` (display Luis) signed up 25 Oct 09:56 UTC and in the next 22 minutes saved 18 tracks, **14 credit Afghan Headspin** (several are the two versions of the same title a few seconds apart). The other four are Aggresivnes, AceNoise and Basstyler (×2). Not a self-vote: the name does not match. Above the Mario bar. Waiting on the editor. Maxuka (`jsrcortegana@hotmail.com`, already marked) saved 71 of his own tracks in five minutes on 24 Oct; those «+» already skip. Hankook added nothing since the 22 Oct note. Kid Ellipsis (`kid_ellipsis@yahoo.com`, display Will G), Urbano, Olivobreaks, DevilBass, Joe Pressa, Obsession and Inner Realms opened accounts and saved nothing.

**30 Oct 2026 pass** (saves since 25 Oct 10:30 UTC). Two new self-dumps the same afternoon. `danielgalvan31@gmail.com` (display Basstyler) signed up 15:02 UTC and in three minutes saved **70/70** tracks that credit Basstyler (34 also credit Bad Legs, 13 The Darrow Chem Syndicate; 31 are Funktasty Crew). `djmight@gmail.com` (display Jormek) signed up two minutes earlier, 15:00 UTC, and in one minute saved **11/11** that credit Jormek. Both were marked the same evening, fase 2, no claim. The first two Basstyler titles (*Braindead*, *Valeria*) are the two Basstyler tracks Luis saved on 25 Oct. Luis and Hankook added nothing in this window and stay unmarked. zarzote and Isaías stayed mixed and under the bar.

**1 Nov 2026 pass** (saves since 30 Oct 18:40 UTC). Narciso pointed at DJ Guanxe. `djguanxe@gmail.com` (display Dj Guanxe) signed up 1 Nov 10:50 UTC and in five minutes saved 8 tracks, **7 credit Dj Guanxe** (6 are Zyn Records). The eighth is *Ready For The Bass* (SluG (FL), DJ Brownie). Above the Mario bar. Marked the same evening, fase 2, no claim. Ficha `/artists/dj-guanxe` exists, `claimed_by` null. Two other accounts also saved him and stay unmarked: Anubis (`fabianarossmarin@gmail.com`, signed up 31 Oct 21:41 UTC, 5/13 credit Dj Guanxe, then AndrewFx and Evil Crew) and AndrewFx (`andrewfx@outlook.es`, already claimed, 114 saves, 5 Dj Guanxe on 31 Oct inside a mixed list). Those votes still count. Inner Realms (`innerrealms.bookings@gmail.com`) dumped 21 of his own tracks in one minute on 31 Oct; the ficha is already claimed by that same account, so those 21 already skip. Thumtakk3 (4/13 Huda Hudia) stays under the bar.

**3 Nov 2026 pass** (saves since 1 Nov 20:10 UTC). Four new accounts on 2 Nov, 18:56–19:57 UTC, all open on the same Dj Guanxe tracks (*El Chicha*, *Nobody Like Us*, *Afro Darkness*). `dannytenerife66@gmail.com` (display Danitfc) saved **15/15** that credit Dj Guanxe, in one minute, 11 of them Zyn Records. Marked the same morning as **family** of Dj Guanxe. `zynbreakrecords@gmail.com` (display ZynRecords) saved 11 in one minute, **9 credit Dj Guanxe** and 10 are the label Zyn Records; the other two credit AndrewFx. Marked the same morning as label **Zyn Records** (`label_id` was null until the public ficha existed). **2 Dec 2026:** ficha `/labels/zyn-records` published; `label_id` set to that row. *Nobody Like Us* is Architektur Records, so the label skip does not touch it. `theacidtriberecords@gmail.com` (display The acid tripe) saved 8, 5 Dj Guanxe then 3 Evil Crew. `suburban7records@gmail.com` (display Suburban7) saved 6, 4 Dj Guanxe then MIAU and Prato. Those two stay unmarked. Juan (`historiasvitales.ofi@gmail.com`, 77 saves in 46 minutes, top AndrewFx 20/77, Dj Guanxe 9) and Fernando (122 in 14 minutes, top Yo Speed 21/122) stay under the bar. Suprime added 61 that do not credit Devis Hard; the family mark does not touch them.

**4 Nov 2026.** Narciso named two accounts. `slug.fl@outlook.com` (display Slug (FL)) signed up 4 Nov 03:38 UTC and in three minutes saved **4/4** that credit SluG (FL): *System Override* (Original Mix, and the PhoenixRising remix) plus two Huda Hudia tracks whose mix is the SluG (FL) 2025 Remix. Marked the same morning, fase 2, credit `SluG (FL)`, ficha `/artists/slug-fl`. `claimed_by` left null, `accepts_bookings` left false. Huda Hudia and PhoenixRising still count. `tonylizana@gmail.com` (display Tony Lizana) signed up 3 Nov 23:30 UTC and in ten seconds saved **4/4** that credit Tony Lizana (*Old Vibes*, *Bass Emotion*, *Dance All Night*, *Feel Back*). Marked the same morning, fase 2, ficha `/artists/tony-lizana`. Same: no claim, no bookings.

**10 Nov 2026 pass** (saves since 3 Nov 10:00 UTC). `doltbreaks@gmail.com` (display Dolt) signed up 10 Nov 13:19 UTC and in 51 seconds saved **4/4** that credit DOLT (*Sakura No Kaze*, *Umbra*, *Low Tide Groove* with Ribotrik, *Ritual Drift* with Buson). No ficha. Marked the same afternoon, fase 2, credit `DOLT`. `claimed_by` left null. Ribotrik and Buson still count. `antonioosuna32@hotmail.com` (display antonio), left unmarked on 6 Oct, added **55** saves on 8 Nov in 130 seconds, **23/55 HatStandy**. The other 32 are other names. HatStandy's ficha has `real_name` null and country UK; the published name is Andy Turner (Bournemouth), not Osuna. **Leave.** Not a family mark. Fernando added 3 (2 Devis Hard) and Juan added 6 (4 AndrewFx). Krognok, Mario, Hankook, Luis, Anubis, the acid tripe and Suburban7 added nothing. Karmic Waves added 487 in 18 minutes on 7 Nov, 420 credit Huda Hudia and 403 are Kaleidoscope Music. Not a self-vote. The standing note stands: do not flag that account.

**19 Nov 2026 pass** (saves since 10 Nov 15:30 UTC). `fl2breaks@gmail.com` (display Fran) signed up 18 Nov 13:14 UTC and in 40 seconds saved **32/32** that credit FL-2. Ficha `/artists/fl-2` exists, country ES, `real_name` null. Marked the same afternoon, fase 2, credit `FL-2`. `claimed_by` left null, `accepts_bookings` left false. Seven of those also credit Dr. Doc; he still counts. Anubis (`fabianarossmarin@gmail.com`), left at 5/13 Dj Guanxe on 1 Nov, added 27 through 18 Nov, **21/27 Dj Guanxe** (12 Zyn Records), spread over six days. The other 6 are other names. Library changed. Above the Mario bar on this slice, not a one-minute dump. **Leave.** AndrewFx (already claimed) saved 5 Dj Guanxe tracks on 15 Nov; those still count. `antonioosuna32@hotmail.com` added 37 between 14 and 16 Nov, **20/37 GODINO** and 11 Devis Hard. Godino's ficha is claimed by `dj.godino@gmail.com` (Antonio Godino Martínez). This account is Osuna. Under the Mario bar. **Leave.** Juan added 4 (3 AndrewFx). Krognok, Mario, Hankook, Luis, the acid tripe, Suburban7, Fernando and Karmic Waves added nothing. Xwile saved 19/19 of his own in 30 seconds; the claim already skips them.

**22 Dec 2026 pass** (saves since 19 Nov 15:00 UTC). No new self-dump. The loud cluster is Dj Guanxe, already claimed by `djguanxe@gmail.com`. On 23 Nov 06:08–06:26 UTC two new accounts signed up four minutes apart: `fabianachurry27@gmail.com` (display Famby) saved **10/13** Dj Guanxe in about 80 seconds (the other 3 are Dubaxface), and `fabianachurry2@gmail.com` (display Fabimusic) saved **12/17** in about 75 seconds (the rest is 1111 and GODINO). Same minutes, Suburban7 (`suburban7records@gmail.com`), left on 3 Nov at 4/6, added **5/5** Dj Guanxe in 11 seconds and is now **9/11**. `yeikoortiz8@gmail.com` (display Yko) signed up at 06:26 and is **7/18** Dj Guanxe, under the 40% line, with a real rest. Anubis, left on 19 Nov, added 4 on 13 Dec and is now **29/44**; 31 of those 44 tracks are also in Dj Guanxe's library. Zyn Records added 4, already label-marked; the two Architektur tracks still credit Dj Guanxe. Danitfc and the acid tribe added nothing. The five sessions of that morning ran back to back and never overlapped: Famby 06:09–06:11, Fabimusic 06:13–06:16, Suburban7 06:17, Zyn Records 06:24–06:25, Yko 06:29–06:34, on the same titles (*Life*, *The Avatar*, *The Bass*, *El Chicha*, *Afro Darkness*, *Nobody Like Us*). It is the second such morning after 2 Nov. Email local-parts `fabianachurry` and Anubis `fabianarossmarin` are a hint only. **Leave all of them** until the editor says otherwise. Yolanda (`yolymb1971@gmail.com`, display Yolanda) had 1 save and on 22 Dec added 29, **19/30 Shade K** and 12 Bamer 29, 16 of them in 28 seconds. No name match. Above the Mario bar on Shade K, with a real second artist. **Leave.** Antonio added 9 Macho in 11 seconds on 19 Nov; library 113, Macho 11. **Leave.** Juan is AndrewFx 34/101. Alvaro (`alvaritoalcovendas@hotmail.com`) is Jormek 48/128, under 40%. Blopabreaks signed up today and saved 20 in 78 seconds, CODE BREAKERZ 10/20, with a rest. The other `/votatus20` lists of about 20 are mixed. Afghan Headspin 19 self-saves and Mr Juanma Montero 20 self-saves are the claimed accounts already taken out of the 20 on 22 Dec; those «+» already skip the charts. Krognok, Mario, Hankook, Luis, Fernando and jrabadan added nothing.

### Artist board — weekly movement (not daily)

Same visual language as **40 Breaks Vitales** (`ChartView` `MovementIndicator`): **NUEVO** / **▲ N** / **▼ N** / **═**, plus a weeks label. The ranking itself stays **all-time**.

- **Two clocks (do not mix them):**
  - **The list is live.** Rank #1 / #4 / #12 updates as soon as someone saves (or unsaves). The page does **not** wait until next Monday to move a name.
  - **The variation compares against exactly 7 days ago.** Arrows compare **live rank now** vs **rank at this same time one week earlier** (saves with `created_at` before `now − 7 d`). ═ means “same rank as 7 days ago”, not “same as yesterday” and not “same as Monday”. The window is always 7 days long whatever the weekday, and nothing resets on Monday: a weekend overtake shows ▲ for a full week and then fades instead of being wiped at a boundary.
  - **History (8 Oct 2026).** Until Sep 2026 the baseline was *this* ISO Monday, which erased weekend overtakes as soon as the week reset (Huda Hudia passed Ed Solo on Sunday ~21:00 UTC and 3 h later both showed ═). From Sep to 8 Oct 2026 the baseline was the *previous* ISO Monday: that fixed the wipe but made the window stretch from 7 days (Monday morning) to 14 days (Sunday night), and the page could not tell the reader which period an arrow covered — Devis Hard showed **▲ 11** on Thursday 8 Oct for a move that spanned 11 days (15th on Mon 28 Sep → 4th). Rolling 7 days replaces both.
- **Cadence of the arrows:** continuous. There is no weekly baseline advance any more. **Weeks on the board / weeks at #1** still use ISO Mondays (`artistMondaySnapshots`); the two clocks are independent.
- **No snapshot table / no cron.** Rebuilt on each request from `saved_chart_tracks.created_at` (`artistRankMapAt` for the 7-day baseline, `artistMondaySnapshots` for tenure, both in `community-monthly/route.ts`). `idx_sct_created` (migration **056**) helps the recency tie-break and this reconstruction.
- **Caveat:** an unsave **deletes** the row, so last week’s reconstructed board is “current remaining saves before Monday”, not a photographic archive of what was on screen then.

**API fields on each `top_artists` row**

| Field | Meaning |
| --- | --- |
| `previous_rank` | Rank on this board (top 50) **exactly 7 days before the request** (rolling, same time of day). `null` = was **not** in the top 50 then → UI **NUEVO**. |
| `weeks_in_top10` | Consecutive ISO weeks **on the board** (the 50), **not** weeks at the current rank. Field name is historical (the board used to be 10). UI label `X sem.` on ranks 2–50 when `> 1`. |
| `weeks_at_1` | Consecutive ISO weeks at **#1** only. UI label `X sem. nº 1` when the leader has `> 1`. |

**UI**

- On-page copy: `charts.community_monthly.artists_subtitle` (ES/EN) states live list + arrows vs 7 days ago. The arrow `title` (`charts.position_up/down/same`) repeats the window.
- Arrows = **position change** vs 7 days ago. Weeks = **tenure** (board vs throne), ISO Mondays.
- Rank **#1** box is always red. One editorial line under the subtitle, #1 only: new leader / climbs to #1 / holds / streak (≥ 4 weeks at #1). Copy in `charts.community_monthly` (`leader_new`, `leader_climbs`, `leader_holds`, `leader_streak`).
- Movement is **not** shown on the Top 100 **tracks** list.

---

## Soulmates ("Almas Gemelas")

User-facing affinity tool inspired by FilmAffinity's *Almas Gemelas*: the user's saved tracks are crossed against everyone else's to surface the people whose lists overlap the most, plus the tracks those people have that the user is missing.

- **Page:** `/[lang]/mi-cuenta/almas-gemelas` → `src/app/[lang]/mi-cuenta/almas-gemelas/page.tsx` mounting `SoulmatesSection` inside `UserSectionShell`.
- **Component:** `src/components/user/SoulmatesSection.tsx` — top 10 cards with avatar, % Jaccard, common-count, sample of common tracks and CTA to the public list (`/u/<id>/tracks`); plus a "What you're missing" list with up to 25 recommended tracks. If that account has an **approved claim** (`artists.claimed_by`), a red tape runs across the top of the card and links to the artist page. When the profile name and the artistic name differ, the tape shows the artistic name in yellow (a profile «Juan Antonio Guerrero» reads as **D-Fast Beats**). An editorial mark or a family mark does **not** get the tape. The suggestions block is headed **PARA DESCUBRIR** at the same size as the summary numbers, on a yellow mark, and the line under it says those rows are the suggestions.
- **Endpoint:** `GET /api/breakbeat/soulmates` (authenticated). Builds, per public user, the set of canonical keys they have saved and computes Jaccard against the requester's set. Thresholds: requester ≥ 5 saves, candidate ≥ 3 saves, intersection ≥ 2 tracks. Recommendations require ≥ 2 soulmates having the track.
- **Self-credits (closed 26 Aug 2026):** a **marked** or **claimed** account does **not** put tracks where **they** are credited into their Jaccard set (catalogue dump would make them everyone’s soulmate). Those «+» stay in My Tracks and the track Top 100. Saves of other artists still count. Same helper as the artist board (`isArtistSelfCreditSave`). Do **not** hide the account (`is_tracks_public`) or drop their whole list.
- **Privacy contract:**
  - The user must have `profiles.is_tracks_public = TRUE` themselves (otherwise the endpoint returns `disabled: true` + reason `'private'` and the UI renders an "Activate" button that flips the flag).
  - Only candidates with `is_tracks_public = TRUE` are considered.
  - The detailed list is **never** included in the soulmates payload — only counts, percentages and a small sample of common-track titles. Anyone wanting the full list still has to follow the public link `/u/<id>/tracks` (which is itself opt-out via the same flag, since it's already public-by-link only).
- **UI controls:** the toggle lives on `/[lang]/mi-cuenta/perfil` ("Lista pública para Almas Gemelas y Top de la Comunidad"). It writes `profiles.is_tracks_public` via `useProfile().update`.

---

## Artist: "seen live" (valoración con estrellas)

- **Component:** `src/components/SeenLiveButton.tsx`
- **Hook:** `useArtistSightings()` in `src/hooks/useUserData.ts`
- User records that they saw the artist live, with **mandatory 1–5 rating** and optional fields (date, venue, event, notes).
- Listed under **SEEN LIVE / VISTOS EN VIVO** (`/mi-cuenta/vistos-en-vivo`) and aggregated with event ratings under **REVIEWS / RESEÑAS** (`/mi-cuenta/resenas`).

---

## Event: attendance vs rating

- **Attendance** (no numeric score): `EventStatusButton` → `event_attendance` (`wishlist` | `attending` | `attended`).
- **Rating + review:** `EventReviewButton` on `/[lang]/events/[slug]` calls `useEventRatings().rate(eventId, { rating, review, attended_at, venue, city, country })` → `event_ratings`. One row per user per event (upsert).

---

## Admin Awards (BreaksPoll interno)

Admin-only back office for a future BreaksPoll. **A vote is a «+»** already stored in `saved_chart_tracks`. There is no second ballot, no nominee table and no public awards page. The public face of those votes stays **`/[lang]/topalltimes`**.

**Where:** `/[lang]/administrator/awards` (sidebar «Awards», card on the admin home). **API:** `GET /api/admin/awards?year=2026|all&axis=release|save&mode=public|raw`. `requireAdmin` only — a collaborator does not enter `/administrator`. `dynamic = force-dynamic`, `maxDuration = 60`, uncached (service role). Engine: `src/lib/awards-board.ts` (`loadAwardsBoard`). It reuses the Top 100 helpers (`artist-self-credit.ts`, `remixer-credits.ts`, slug maps, `countryIsoCodesFromCode`). It does **not** call or refactor `community-monthly`.

### Why «Votos» is not the home card «Saved Tracks»

The admin home card **Saved Tracks** (`/api/admin/stats`) is `count(*)` of **every** row in `saved_chart_tracks` — all years, public and private lists, hydratable or not. On 4 Oct 2026 that card showed **4418**.

Awards opens on the **current UTC year**, axis **Lanzamiento** (`release`), mode **Como en público** (`public`). The KPI **Votos** (`edition.saves`) is only the «+» inside that cut. The caption under the number says «+ de este corte». A figure around **2700** on that default is the 2026 public edition, not a missing third of the archive.

| What you are looking at | What it counts |
| --- | --- |
| Home **Saved Tracks** | Every `saved_chart_tracks` row |
| Awards **Votos**, default | Public lists, tracks whose **release year** is the selected year |
| Awards, **Edición → Todos los años** | Every hydratable public «+», all release years |
| Awards, mode **Crudo** | Same cut, plus private lists (`is_tracks_public = false`) |

Also outside a given edition: «+» whose track has **no release year** (they sit in the year histogram as **Sin año**, and they enter the edition only with **Todos los años** or when the axis is **Año del voto** and `created_at` falls in that year). A save whose live row and snapshot have **no canonical key** never becomes a fact (`coverage.orphan_saves`). Do **not** “fix” the KPI so it matches 4418, and do **not** add a new vote table.

### Two universes (artists match the public Top; song awards do not)

The public song chart, from 6 Oct 2026, drops a fichado / claim / family «+». **This awards cut still counts that «+» on tracks.** Do not “align” the two.

1. **Tracks** (Tema del año, Remix, Tema español, Tema inglés, Tema estadounidense, Tema del resto del mundo, and the per-year “most voted” line): public lists in `public` mode. Sort **unique users, then «+»**. **Self-votes count.** A label mark does **not** remove the song from this count.
2. **Artists, labels, countries, Revelación:** the artist board. In `public` mode, skip editorial mark, approved claim, family mark (`loadSelfCreditSkipMap`) and label-mark dumps (`shouldSkipLabelSave`). Aggregators do not compete as labels: DistroKid, TuneCore, CD Baby, Amuse, RouteNote, UnitedMasters, Artistfy, Create Music Group (`AGGREGATOR_KEYS`; a name that starts with the aggregator key counts too).

`raw` drops those skips and includes private lists. It is an audit view. Do not nominate from it. Do not infer identity from `display_name`, username or email. Do not cap credits at 1. Do not sort the artist side by unique fans.

### Filters

- **Edición.** Default: current UTC year. `all` / **Todos los años** → `year = null` (no Revelación category). API rejects a year outside 1950–2100.
- **Eje.** `release` (default): the track’s release year (`release_date` year, else `release_year`). `save`: UTC year of `saved_chart_tracks.created_at`.
- **Modo.** `public` (default) or `raw`.

**Revelación** exists only for a concrete year. It is a new artist, not “quiet last year”. The ficha field **`artists.founded_year`** is the year of the first real release, not the earliest track in our catalogue. That year falls in the edition year **or the year before** (2026 → 2025 or 2026; 2027 → 2026 or 2027). A start in 2024 or earlier keeps them out. No `founded_year` means they stay out: a veteran whose first Beatport listing is 2025 is not a breakthrough. Among those, at least **2** artist-board credits in the open cut, same axis and same skips. The row shows `inicio <year>`. A veteran with no activity in the previous year is not a breakthrough: listens only exist from 6 Oct 2026, so “zero in 2025” used to pass almost everyone. Migration **118** added the column. The admin ficha has **Año de inicio**. Backfill only copied `era` when it starts with a concrete year (`2025-present`, `2006-present`); a decade (`2020s-present`) stays null until someone fills it.

**Por año de lanzamiento** is a histogram of the **mode**, not of the edition. With axis `release` it does **not** change when you pick another edition year (the hint on the panel says so). With axis `save` and a year selected, the bars are only the «+» made that year, split by the track’s release year. Each row’s play button is that year’s most-voted track (same track sort: unique users, then saves).

**Por país** uses the artist-board credits of the edition. A compound country (AU/UK) credits **both** codes. Spanish prizes require a catalog country that contains `ES`. UK prizes require `GB` (`UK` on the ficha normalizes to `GB`; `AU/UK` counts). **Estados Unidos** is the ficha country `US` only (`USA` normalizes to `US`). Canada, Mexico, Brazil and the rest of the continent are **resto del mundo**, not a US prize. **Resto del mundo** is a ficha that has a country and none of its codes are Spain, the UK or the United States. A track is “resto” only when it is not already Spanish, British or from the US. No ficha, or a ficha with no country, is coverage — not a prize, and not “resto”. Label strings merge through `buildFullLabelSlugMap` (suffix keys).

The board is five blocks, in this order: **Internacional** (the year prizes), **España**, **Reino Unido**, **Estados Unidos**, **Resto del mundo**.

### Categories (phase 1 only)

Top **5** nominees each. Order:

1. **Tema del año** / **Tema más votado** (all years)
2. **Remix del año** — same cut, only if `mix_name` names a remixer. Generic *Original Mix* / *Breakbeat Remix* do not invent one.
3. **Mejor productor** — artist-board credits, remixer included.
4. **Mejor sello** — one «+» credits the track’s label, unless it is an aggregator or a label-mark skip.
5. **Revelación** — only when a year is selected. `founded_year` in that year or the year before, then the same artist-board sort inside the cut.
6. **Artista español** / **Sello español** / **Tema español** — Spain via ficha country, as above.
7. **Artista inglés** / **Tema inglés** — same rules, ficha country `GB` (stored `UK` counts; a compound such as `AU/UK` counts). No UK label prize.
8. **Artista estadounidense** / **Tema estadounidense** — ficha country `US` only. No US label prize.
9. **Artista del resto del mundo** / **Tema del resto del mundo** — country set, and not Spain, the UK or the United States (Canada, Mexico, Brazil, Australia, the rest of Europe, Japan). No “resto” label prize.

BreaksPoll categories that do **not** come from saves stay **out**: Best DJ, Album, Radio, Club Night, Large Event, Mix, Free Track. Do not grey them in and do not invent a vote for them.

### Coverage

Chips and lists describe the **mode** (all years of that mode), not the edition year:

- **Sin año** — distinct tracks with no release year.
- **Sin ficha** — `orphan_saves`: rows in the mode that never became a fact (no canonical key).
- **Agregador** — «+» whose label is an aggregator (those saves still count as track votes; they do not win Mejor sello).
- **Artistas sin país** — top 8 credit names with no ficha or a ficha without a country.
- **Sellos sin ficha** — top 8 label strings that do not resolve to `labels`.

**Con país** on the KPI row is the share of artist-board credit events in the **edition** that resolve to a ficha with at least one ISO country. That percentage is not “votes with a country”.

### Playback

Explicit tap only (this is not a shared-link landing). Priority: hosted full audio (`/api/audio/…`) over a store sample, over Bandcamp (`/api/bandcamp-preview`), over YouTube. Beatport sample hosts go through `/api/audio-proxy`. The preview queue is every unique `play.src` in the current board (`usePreviewAudioGated`, `primePreviewInGesture` inside the click). YouTube mounts **one** `LazyYouTubeEmbed` under the row that was tapped. `playSlotId` is the row slot (`cat:<id>:<rank>` or `year:<label>`), not the canonical key, so moving the iframe does not look like a stop. A second tap on the same slot pauses or closes it. Awards preview items do not carry a `save` payload, so these plays are not written as track plays.

### Layout

The page does not add its own horizontal padding: `.admin-content` already pads (`1.25rem 1.5rem`; under 768px, `1rem 0.75rem`, so the 4px ink shadow does not force a horizontal scroll). Country rows are a list until `sm`, then a table. Year bars and the year table start at `xl`; below that, a list. Category cards are one column until `lg`. Play targets are 44px. Long titles wrap. Track nominees and the per-year top track show the **cover** (`artwork_url`; YouTube falls back to `i.ytimg.com`). Beatport, Discogs and YouTube covers go through `/api/og/image-proxy` so the thumb does not 403. A broken image falls back to the rank square. The rank stays as a small number on the corner of the cover.

### Do not

- Treat the home **Saved Tracks** count as the awards ballot, or change **Votos** to match it.
- Add a votes table, a public awards route, or the BreaksPoll categories that saves cannot fill.
- Apply the artist/label skip to the **track** totals, or drop self-votes from Tema del año.
- Point Awards at `/api/admin/tracks` (that route is the raw all-users dashboard, different rules).
- Refactor `community-monthly` to “share” this aggregator. Awards copies the helpers; the public Top 100 stays as it is.
- Point **Escuchas** at this ballot. That page counts `track_play_events`, not «+».

---

## Admin Escuchas

Admin-only twin of Awards. **A listen is a row in `track_play_events`** (logged since **6 Oct 2026** when a preview or inline YouTube actually starts). It is not a «+». There is no public listens chart. Pausing and pressing play again does not add a row (24 Nov 2026). The preview bar’s restart button (`↺`) does, and so does one seek gesture on that bar that lands 60 seconds or more earlier than where it began. The 4-second per-tab debounce still collapses a double tap. Short scrubs do not add up. Deck and mix bars have the same button and do not write a track listen.

**Where:** `/[lang]/administrator/escuchas` (sidebar «Escuchas», card on the admin home). **API:** `GET /api/admin/escuchas?year=2026|all&axis=release|save&mode=public|raw`. Same engine as Awards (`loadListensBoard` → `loadAwardsBoard` with `metric: 'plays'`). `requireAdmin` only.

The home tile **Escuchas** (`/api/admin/stats`, key `plays`) is `count(*)` of every `track_play_events` row, the same split as Saved Tracks vs the Awards KPI. The number on this page is the open cut. Do not make the tile match the KPI.

Same five blocks and the same phase-1 categories. Revelación uses `artists.founded_year` from Awards (edition year or the year before), not “no listens in the previous year” and not the earliest catalogue credit. The number on each row is listens (then distinct logged-in listeners). Anonymous plays (`user_id` null) raise the listen total and do not invent a listener. A play whose canonical key does not resolve to the catalogue is coverage (**Sin tema**), not a nominee.

**Filters.** Edition works as on Awards. The page **opens on axis `save`**: the UTC year of `track_play_events.created_at` (the UI says **Año de la escucha**). The toggle can switch it to **Lanzamiento**. Awards opens the other way: release year first, vote year second. **Como en público** skips a marked / claimed / family account’s own credit and a label-mark dump on artists, labels, countries and Revelación. That same listen does not raise the **track** total either (4 Nov 2026): a marked, claimed or family account listening to a track that credits them stays in the table and off the ranking. Anonymous plays and the house account still count. A label mark does not drop the song’s listens. **Crudo** keeps the self-listen on the track, for the audit. Plays are not a public list: `is_tracks_public` does not remove a listen.

**Playback** is the same tap-to-play queue as Awards and does not write a new `track_play_events` row (the preview item has no `save`).

### Do not

- Rank Escuchas by «+», or Awards by plays.
- Put a marked / claimed / family self-listen back on the **public** track total. Raw mode keeps it. Do not delete the row.
- Hide anonymous plays, or treat every anonymous play as one shared user.
- Add a public `/escuchas` route.

---

## Admin Trampas

Admin-only ranking of accounts that are **already** marked: editorial artist, approved claim, family, or label. **Where:** `/[lang]/administrator/trampas` (sidebar «Trampas», button on the admin home). Loader: `loadCheatBoard` in `src/lib/cheat-board.ts`. The admin layout already requires `role = admin`. No public route.

A «+» or a listen counts when the track credits that marked name (artist, claim, or family — same test as `isArtistSelfCreditSave`) or when the track’s label is the marked label (`shouldSkipLabelSave`). A row that is both stays once, under **a su nombre**. The rank is the sum of those rows. The rest of the account’s library is shown beside it and does not move the rank. Rows that do not resolve to a title stay out of the rank and are counted as *sin ficha*. Nothing is deleted and nobody is newly marked.

Beside the unique-track counts, the card shows what share of that name’s (or label’s) published catalogue those tracks are: `45 temas · 50% de 90`. The denominator is published store + YouTube rows, the same cut as `/votatus20`, matched with the same self-credit test. A voted or listened track that is not in that catalogue (an old 40 Breaks row, a Beatport Top 10 save) still enters the denominator, so the share cannot go over 100%.

The first load reads that published catalogue (about 29,000 rows) plus the marked accounts’ saves and listens. The page title shows at once, with a line that says what is loading. A second visit within 30 seconds reuses the same board. Reloading while it is still loading used to stack several full reads and stretch the wait past 40 seconds.

Name self-votes and name self-listens are the ones the public lists already drop. Label rows still count on the public song chart; this page only shows the volume.

### Do not

- Mark, unmark, or delete saves or plays from this page.
- Infer a mark from display name or email. The list is the existing mark tables plus `artists.claimed_by`.
- Add a public `/trampas` route.

---

## Favorites vs ratings vs saves

- **Favorite** = bookmark / "I like this" — no stars (artists, labels, events, mixes).
- **Save** = "+" on a chart row — adds it to My Tracks, no stars (`saved_chart_tracks`).
- **Rating (1–5)** = **only** **seen live** (artist) and **event review** (event) — both are "I was there" experiences.

---

## Fan counter

`FanCounter` shows aggregate counts from favorites / attendance (events), not an extra user action.

---

## Code pointers

- `src/hooks/useUserData.ts` — every user hook: favorites, sightings, attendance, event ratings, **saved_chart_tracks** (`useSavedChartTracks`), **Breakbeat DNA** (`useBreakbeatProfile`).
- `src/components/user/` — `UserSectionShell`, `OverviewSection` (**`BreakbeatDNA`**), `FavoritesSection`, `SightingsSection`, `EventsSection`, `ReviewsSection`, `MixesSection`, `TracksSection`, **`SoulmatesSection`**, `ProfileSection`.
- `src/app/api/breakbeat-profile/route.ts` — generate + upsert DNA (user JWT; RLS applies).
- `src/components/FavoriteButton.tsx`, `SeenLiveButton.tsx`, `EventStatusButton.tsx`, `EventReviewButton.tsx`, **`SaveTrackButton.tsx`**, **`TrackShareButton.tsx`**.
- `src/lib/share-track.ts` — builders + parser for `?play=<source>:<id>` URLs (chart / featured / beatport / vinyl); **`buildBeatportTopInternalPath`**, **`resolveBeatportPlayId`**, **`beatportShareOriginFromSnapshot`** for Top 10 fichas; **`formatTrackReleaseDisplay`** for saved-track release lines.
- `src/lib/shared-track-landing.ts` — server resolve for `/charts?play=chart:|featured:|vinyl:`. Statuses `audio` / `video` / `no_audio` / `missing`; `null` on a bad param or a failed read. Cached public client. Casts the `chart_editions!inner` embed.
- `src/components/SharedTrackLanding.tsx` — the popup in the first HTML, portaled to `document.body` after hydrate (`z-[205]` above the cookie banner). Tap plays; vinyl embed stays inside the dialog.
- `src/lib/shared-track-bus.ts` — `registerSharedBundle` / `getSharedBundle`. ChartView publishes the full week/year queue here so the landing (or `extendPreviewQueue`) can grow `1 / 1` into `N / total` without restarting audio.
- `src/components/ChartView.tsx` — renders New Releases, the archive and (no longer on the public page) the old 40 Breaks rows; hosts the `canonicalGroups` memo that feeds `relatedRefs` to every `SaveTrackButton`. With `sharedLandingHandled`, a shared `?play=` only locates, scrolls and extends the queue. Without it (and for ⌘K `?play=1`) it still arms play / `TapToPlayOverlay`.
- `src/components/BeatportTopTracks.tsx` — resolves `?play=beatport:<id>` inside the artist/label profile (expand accordion + scroll + `TapToPlayOverlay` modal; the tap plays) and embeds a `TrackShareButton` per row.
- `src/components/TapToPlayOverlay.tsx` — "TAP TO PLAY" modal for **artist/label** `?play=beatport:` (and any `/charts` deep-link the server landing did not handle). The receiver's tap is the gesture that starts playback. `/charts` shared links use `SharedTrackLanding` instead.
- `src/app/api/public/user-tracks/route.ts` — read-only public payload for shared lists; joins `chart_editions` to expose `week_date` so the client can build share links.
- `src/app/api/admin/tracks/route.ts` — aggregated admin stats.
- `src/app/api/admin/users/route.ts` — admin user list (search by email + name + username; sortable counts).
- `src/app/api/admin/users/[id]/engagement/route.ts` — favorites / mixes / saved tracks for the users drawer (`origin` + `beatport_url` on `beatport_top` rows).
- `src/components/admin/AdminUserEngagementDrawer.tsx` — drawer from `/administrator/users`; internal `?play=` links (Beatport Top 10 → ficha, not Beatport.com).
- `src/components/admin/AdminTable.tsx` — shared admin table; search debounce + immediate clear.
- `src/app/[lang]/administrator/users/page.tsx` — users list (stale-response guard).
- `src/components/LazyDeckAudioProvider.tsx` — gate + dynamic import of the audio engine; **`PendingActionRunner`** for first-play deep links. Keeps a **stable shell** around `{children}` (`engineOnly` + `onBind`) so the first Play doesn't remount the page tree (the weekly accordion in `/charts` preserves `openPicks` / `openForty`). **Portals** the player overlays to `<div id="ob-audio-overlays">` under `document.body` so `position: fixed` always resolves against the viewport.
- `src/components/deck-audio-context.ts` — shared `DeckAudioContext` so the lazy provider and the engine module publish/consume the same value without import cycles.
- `src/hooks/useGatedDeckAudio.ts` — **`usePreviewAudioGated`**, **`useMixAudioGated`** for list UIs before the engine is mounted.
- `src/components/DeckAudioProvider.tsx` — global preview `<audio>` + **`MiniPreviewBar`**; **`previewBlocked`** flag and **`PreviewAutoplayOverlay`** when `audio.play()` hits `NotAllowedError` (⌘K `?play=1` flow only — `/charts` shared links use `SharedTrackLanding`, fichas use `TapToPlayOverlay`, neither attempts autoplay); overlay artwork via **`next/image`** (`/_next/image`) + ♪ placeholder on `onError`; **`usePreviewAudio()`** / **`usePreviewAudioMaybe()`** re-export preview API (gated hook delegates here after load). Supports an **`engineOnly`** mode that returns `null` and reports its context value / overlays via `onBind`. `MiniPlayerShell` reads **`useViewportBottomOffset`** so the bar stays glued to the visible bottom edge in iOS PWA standalone after lock/unlock, orientation change or returning from Web Share (Facebook / WhatsApp / etc.).
- `src/components/BackToTop.tsx` — same `useViewportBottomOffset` compensation as the player so the up-arrow doesn't float mid-screen in PWA after sleep/wake or share-and-return.
- `src/hooks/useViewportBottomOffset.ts` — shared hook for the iOS PWA viewport drift fix. Listens to `visualViewport.resize/scroll`, `pageshow`, `focus`, `orientationchange`, `visibilitychange` and re-measures at 80/250/600 ms after each wake event.
- `src/app/[lang]/topoptimal/page.tsx` — Top Optimal, the tabbed page, opened on Current (last 90 days).
- `src/app/[lang]/topalltimes/page.tsx` — the same tabbed page, opened on All-time (published URL).
- `src/lib/awards-board.ts` — admin Awards engine (same «+», edition cut ≠ home Saved Tracks count). Spec: *Admin Awards* above.
- `src/app/api/admin/awards/route.ts` — `GET` admin-only, `year` / `axis` / `mode`.
- `src/app/[lang]/administrator/awards/page.tsx` — Awards dashboard (playback + layout). `RankBoardView` is shared with Escuchas.
- `src/app/[lang]/administrator/escuchas/page.tsx` — same board, metric = plays. `GET /api/admin/escuchas`. Spec: *Admin Escuchas* above.
- `src/app/api/public/charts/community-monthly/route.ts` — Community Top (public, all-time; slug preserved; **chunked `.in()`**; artist movement rebuilt from `created_at` vs ISO Monday UTC; **self-credits skipped** via `artist-self-credit.ts`; **remixer names** from `mix_name` via `remixer-credits.ts`).
- `src/lib/remixer-credits.ts` — parse remixer names from `mix_name`; merge Beatport `remixers[]` into `artists[]` (scripts copy: `scripts/lib/remixer-credits.mjs`).
- `src/lib/artist-related-content.ts` — artist/label chart links + New Releases accordion (`fetchArtistFeaturedPicks` matches `artist_names_text` **or** remixer in `mix_name`).
- `src/lib/artist-self-credit.ts` — skip map (editorial artist marks + `claimed_by`; editorial label marks); artist-board bump + Soulmates Jaccard (`isArtistSelfCreditSave`). Label skip is artist-board only (`shouldSkipLabelSave`). Live marks + Afghan/DKR audit: *Editorial marks in production* above.
- `src/app/api/admin/users/[id]/route.ts` — user detail + editorial artist/label mark / unmark.
- `src/components/CommunityMonthlyTop.tsx` — Top Optimal UI: the Current / All-time tabs (in-page switch, per-tab copy kept in memory), artist board 10→50 and track list.
- `supabase/migrations/070_editorial_artist_marks.sql` — `editorial_artist_marks` (phase 2, no bookings).
- `supabase/migrations/071_editorial_label_marks.sql` — `editorial_label_marks` (conduct mark, artist-board skip for that label).
- `src/app/api/breakbeat/soulmates/route.ts` — Soulmates affinity (authenticated).
- `supabase/migrations/053_saved_chart_tracks.sql` — table + RLS.
- `supabase/migrations/056_community_top_and_soulmates.sql` — `profiles.is_tracks_public` + `idx_sct_created`.
- `supabase/migrations/064_breakbeat_profiles_rls.sql` — `breakbeat_profiles` shape (IF NOT EXISTS) + **owner-only RLS** + revoke `anon`.
- `supabase/migrations/057_chart_featured_tracks_release_date.sql` — `chart_featured_tracks.release_date DATE` (full publish day for *New Releases*; complements the existing `release_year`). The same field also lives in `chart_tracks.release_date` and inside `artists.beatport_top_tracks` / `labels.beatport_top_tracks` JSONB so every list (including *My Tracks*, the public shared list, Community Top, Soulmates recommendations and admin stats) can render `YYYY-MM-DD`.

### Release-date display in saved snapshots

Every consumer of `saved_chart_tracks` (My Tracks own + public, Community Top, Soulmates recommendations, admin Tracks dashboard) renders the full publish day via the helper **`formatTrackReleaseDisplay(release_date, release_year)`** in `src/lib/share-track.ts`. The fallbacks are explicit:

1. `release_date` matches `YYYY-MM-DD` → render `YYYY-MM-DD`.
2. Else `release_year` → render the year as string.
3. Else `null` → render nothing.

`saved_chart_tracks.snapshot` carries `release_date` for `beatport_top` saves so the date survives even after the source row is rotated out of `artists.beatport_top_tracks`. The reverse path (filling `release_date` on **pre-existing** snapshots) is `scripts/saved-tracks-backfill.mjs`, which performs an **additive merge** (`mergeSnapshotAdditive`): only missing fields get written, user-visible metadata is never overwritten. Flag **`--scrape-beatport`** scrapes Beatport directly for `beatport_top` saves whose snapshot lacks the date and whose origin artist/label JSONB no longer carries the track. Sorting on `My Tracks → release` is deterministic via **`releaseSortTimestampMs`** (UTC milliseconds: day precision when known, Jan 1 of the year otherwise) so two saves added the same week sort by **release date**, not by `created_at`.
