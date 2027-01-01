# OPTIMAL BREAKS — The Breakbeat Bible

> Archive, magazine, guide, agenda and scene memory. A project dedicated to preserving and celebrating breakbeat culture worldwide.

![Next.js](https://img.shields.io/badge/Next.js-14-black) ![TypeScript](https://img.shields.io/badge/TypeScript-5-blue) ![Tailwind](https://img.shields.io/badge/Tailwind-3.4-06B6D4) ![Supabase](https://img.shields.io/badge/Supabase-2.45-3ECF8E)

**Spanish summary:** [README.es.md](./README.es.md)

**Repository root:** Clone or open the directory that contains **`package.json`** at the top level (for example the folder named **`web optimalbreaks`** on your machine). That folder is the Git and **npm** root: run all install/dev/DB commands from there, and keep **`.env.local`** beside `package.json`. Parent folders that only wrap this project are not the repo root.

---

## What is Optimal Breaks?

Optimal Breaks is a bilingual (ES/EN) web platform dedicated to the history, artists, labels, events, scenes and culture of breakbeat music — from the Bronx in the 1970s to the present day.

The site features an interactive DJ deck with real audio playback and scratch capability, a fanzine/club aesthetic inspired by xerox culture and rave flyers, and a full editorial structure covering every aspect of breakbeat worldwide.

---

## Content Distribution

The project separates **reference content** from **editorial content**.

### Structural / reference pages

These sections should hold the most stable, navigable and encyclopedia-like information:

- **History** — the core historical narrative: origins, UK, US, Andalusia, Australia, decline and digital era
- **Artists** — key names, timelines, artist directories and canonical references
- **Scenes** — territory-based overviews (Bronx/NY, UK, US/Florida, Andalusia, Australia, global digital scene)
- **Labels** — labels as infrastructure: who shaped the sound and why they matter
- **Organizations** — promoters, booking brands and umbrella entities (e.g. Raveart as promoter + label arm); linked from labels and events
- **Events** — festivals, club nights, iconic past events and current agenda
- **Mixes** — essential sets, radio shows, YouTube/Mixcloud-era continuity

### Blog / editorial layer

The **Blog** is reserved for pieces that are more interpretive, essayistic, comparative or memory-driven. Examples:

- UK breakbeat vs US breakbeat
- the Andalusian boom and the `Break Nation` documentary
- the global decline of breakbeat and its latent survival
- Camden, white labels, pirate radio and record-shop culture
- Beatport, YouTube, Mixcloud and the people who kept the scene alive
- first-person or scene-memory articles tied to travel, shops, radios or local experiences

**Fortnight article (Oct 2026).** Every two weeks: `node scripts/generar-blog-agente.mjs --quincena [YYYY-MM-DD last day]` (`--solo-datos` prints the data and stops). It reads the 14 days of New Releases (by store release date), the `/topalltimes` artist board, track and mix plays, debut artists, BPM/key, new sessions and upcoming releases. That data is stored in **`blog_posts.digest`** (jsonb, migration `091`) and the post page renders it with **`FortnightDigest`**: cover mosaic, stat tiles, an «Out this fortnight» grid (one **track** per cover, never a release: tracks on the same release don't share plays or votes; the twenty most played first, live, listens only; ▶ and + on the cover, the + saves the track that plays), play and vote rankings with artwork and bars, artists, Top 100 stars, labels, BPM histogram and debut artists. **Only tracks released in those 14 days**: no sessions, no upcoming releases, and «Most voted» drops votes for tracks from other dates (editorial decision, 16 Oct 2026). Every track has a **▶** (cover, ranking row, Top 100 thumbnail) that plays in the global player with all the article's tracks queued; the script computes the source (`audio_src`) with the same rule as `/charts`. `--forzar --mantener-textos` refreshes the data without rewriting title or copy. The model only writes **one or two sentences per block** (`digest.copy.es/en`); `content_es/en` is a short HTML built from those sentences (search and JSON-LD) and is not rendered when a digest exists. It is **published immediately** (`category = ranking`, tag `quincena`; `--borrador` keeps it as a draft), with the highlighted tracks in `beatport_tracks` («Escuchar la quincena»). Votes come from `GET /api/public/charts/community-monthly?since=…&until=…` on production, so they follow exactly the `/topalltimes` rules; deploy before running it. It never overwrites a published fortnight unless `--forzar` is passed. Editorial decision (16 Oct 2026): the first long-form text version was unreadable; the fortnight is charts and artwork, not prose. «Most played» and «Most voted» use the same row as Tracks and the Top 100 (artwork, linked credits, ▶, BPM, key, +, share, Spotify, TIDAL and Beatport) and keep the count bar. The blog column is ~750 px wide, so the buttons sit under the title (aligned with the text) and the bar spans the full row; the closing playlist does the same with `BeatportTopTracks stacked`. CTAs along the article (`Cta` in `FortnightDigest`): «Play the fortnight» (whole queue) after the intro, the latest week on Tracks after «Out this fortnight», create account / My Tracks after «Most voted», the Top 100 after the stars, and claim your profile after «New to the catalogue». Signed out, the account ones go to `/login`. Tapping the track in the bottom player goes back to the spot in the article where ▶ was pressed (`spotId`: the same track shows up in cards, rankings and the Top 100, and each ▶ stores its own row as `domId`). Inside the article, tapping a card or row (cover, title, bar) acts like ▶: it plays or pauses and **never** sends the reader to `/charts` (`cardPlayWith` in `FortnightDigest`; editorial decision, 17 Oct 2026: the article keeps the reader). Buttons and artist/label links keep their own behaviour. Sharing (player and lists) **never** points to the article: always `/charts?play=featured:<id>`. The closing playlist does it with `BeatportTopTracks shareToCharts` (id taken from `saveRefsByUrl`; `/charts` finds the week on its own). The closing playlist (`beatport_tracks`, 20 tracks max) is titled «The fortnight's N essentials» with a line saying how it is picked (exclusives → most played → most voted → Top 100 stars), followed by a yellow CTA «Want all N tracks?» to `/charts` naming the New Releases weeks the fortnight spans. **R / F video (admin):** on a post with `digest`, the R (1080×1920) and F (1920×1080) buttons render a ~28 s code-drawn video (`animFortnight` in `src/lib/page-reel-design.ts`, no AI) with data, not the article text: counting stat tiles + scrolling covers, most played and most voted countdowns («X LEADS» / «X ON TOP»), who released the most (growing bars + LEADER), Top 100 stars with portraits, labels, average BPM + histogram and a closing wall of the fortnight's covers («N RELEASES»). «Debut» means first track **in our catalogue**, not the artist's career debut: the article calls the block «New to the catalogue» and the video only puts that count in the ticker, never next to covers (a Shade K cover under «73 DEBUTS» was misleading, 16 Oct 2026). A data ticker runs along the yellow top bar and each scene slides out with a red wipe. Empty scenes are skipped. Relative `/images/...` portraits are sent absolute because `/api/admin/share-reel-images` only accepts https.
**Live list (17 Oct 2026).** Editorial decision: the article is not frozen on publication. «Most played» and «Most voted» are recomputed server-side by **`getFortnightLive`** (`src/lib/fortnight-live.ts`, 5-min `unstable_cache`): New Releases tracks released between `from` and `until`, plays (`track_play_counts_for_keys`) and votes accumulated **since each track came out** until now, with the Top 100 song rules (private profiles out; self-votes by marked, claimed and family accounts out). Over time the head start of early-fortnight tracks fades. If the read fails, the page falls back to the count stored in the digest. With live data, each ranking's h2 names the leader and the line below is built from the numbers (never written by the model, which would contradict them). The note under the ranking reads «Live… Updated <day · time>». The title is fixed and generic (`tituloQuincena` in the generator); the URL never changes because the slug carries the dates. The model no longer writes `played` / `voted` nor names the leaders in the intro or excerpt. Counting only each track's first 7 days was dropped: it shortchanged early-fortnight tracks and delayed publication by a week.

**Factory reel for every article (8 Nov 2026, migration `105`).** Every article published since 8 Nov gets a 60 s vertical reel, no voice, in the A · Fanzine design (paper, cut-outs, yellow labels) over the article's track. The PC render queue (Video Factory, `fabrica.optimal_reel`) polls `blog_posts` every 10 min and renders it. The site writes the script once: `GET /api/blog-reel/<slug>` (service key only) reads the article, gathers the real images (cover, artworks, artist photos, label logos) and asks OpenAI for the scenes; if that fails it builds a script without AI. It is stored in `reel_spec`. The MP4 goes to the public `blog-reels` bucket and `reel_url` points to it. The admin **R** button on the article downloads that video without the segment picker (F is still drawn in the browser). With no reel, R works as before. Every other R/F (a track, a set, a New Releases week, the all-time top, the day reel) is drawn in the browser on click. The caption names artists and labels in the text, and appends an Instagram @ at the end when the profile has one (artist `socials.instagram`; a label, its site or its linked organisation). No handle is invented. Woter's gift also tags `@optimal.breaks` and `@woter_dj`. Full table: `docs/REELS_Y_VIDEOS_SOCIALES.md` (*Menciones @* and *Quién pinta el vídeo*, 10 Nov 2026). `reel_status`: `en_cola`, `hecho`, `fallo`; `pedir` re-renders it (also for articles older than 8 Nov). Nothing is posted to Instagram.

**Freezes for the Instagram reels (25 Oct 2026, migration `097`).** Godino records a reel about the article the day it comes out, and it goes up the next day. Whoever arrives from Instagram has to see what the video says. Two cases, both **72 h**, then everything is live again, including the votes and plays from those days (nothing is lost; it just shows up later). Numbers and order come from the same snapshot, so a #1 can never show fewer votes than the #2.
- **Fortnight / quarter article (automatic).** For 72 h from `published_at`, `getFortnightLive(from, until, topN, { slug, publishedAt })` returns a snapshot instead of the live count: the first render after publishing computes live and stores it in `public_freeze_snapshots` (`article:<slug>`). The article, its card on `/topreleases` and the home fortnight card share it. The note under the rankings reads «Snapshot of <day · time>: these figures stay put until <day · time>». Nothing to run. `semana` articles are already a snapshot and are not affected.
- **«Freeze the tops» (on request).** `node scripts/top-freeze.mjs freeze [--hours=72] [--note=…]` (guide: `run top-freeze`, npm `db:top:freeze`) opens a row in `top_freezes`. While it is open, these show the snapshot: Top 100 tracks, artists and countries on `/topalltimes` (yellow banner with the freeze and thaw times), the home Top 10 (`view=artists`), the home fortnight card, `/topreleases` cards and the «N saves · M fans · K tracks» of every artist page (`getCommunityArtistBoard`). Snapshot keys: `page:<id>` / `community-top` (one capture at 100 tracks + 150 artists, each request slices its part), `artist-board`, `fortnight:<from>:<until>:<topN>`. After 65 s (state cached 60 s) the script requests the pages so the snapshot is taken right away, then prints `status`. It thaws by itself at `until`.
- **«Unfreeze the top».** `node scripts/top-freeze.mjs unfreeze` sets `ended_at` and deletes that freeze's snapshots. Live again in ≤ 1 min (≤ 5 min for the home Top 10, CDN). `status` shows whether something is frozen and which snapshots exist. It does not touch the 72 h of an article.
- **Always live:** `?since=&until=` on `community-monthly` (the article generator), My Tracks, `/charts`, the Temazos 2026 playlist (`loadFortnightLive`, uncached), admin. Votes and plays are still recorded during a freeze. If a snapshot fails to load or save, the page falls back to live rather than breaking. Code: `src/lib/public-freeze.ts`. Snapshots are deleted after 14 days (pg_cron `public-freeze-snapshots-retention`).

**Quarters (17 Oct 2026).** To cover past months: `node scripts/generar-blog-agente.mjs --trimestre YYYY-MM` (first month: 01, 04, 07 or 10). Same article with `digest.kind = 'trimestre'`. The slug is `trimestre-breakbeat-<from>-<until>` and the tag is `trimestre`. Titles go by season: «Los más votados del verano de 2026» / «The most voted tracks of summer 2026» (July–September), spring (April–June), autumn, winter. Live rankings show 20 tracks instead of 10 (`getFortnightLive(from, until, 20)`). Copy says «quarter». The closing CTA names the months rather than 13 weeks. The R/F video says `QUARTER`. Plays only exist from **6 Oct 2026**: for an earlier period the ranking note says so, and «Most played» reflects listening since then. Votes go back to the start. The article date is not the day the script runs: a few days after the quarter closes (spring, 4 Jul; summer, 5 Oct; the others, 5 days later), at 10:00 Madrid. Published: spring (4 Jul 2026) and summer (5 Oct 2026). The cover (list, home, article header and share card) is three artworks from `digest.covers`, as vertical thirds; the share image is one 1200×630 JPEG. If a cover is mostly white and the picture sits on one side (Yo Speed — No Brakes: the face on the right), that third crops to that side. The track stays.

**Events agenda article (17 Oct 2026).** The forward-looking pair of the fortnight: `node scripts/generar-blog-agente.mjs --agenda [YYYY-MM-DD first day]` (default: today in Madrid). Detail under Events: poster mosaic, live night list, and the R/F reel on the article.

**Next-week releases article (24 Oct 2026).** «As of today: the breakbeat releases expected from … to …». `node scripts/generar-blog-agente.mjs --semana [YYYY-MM-DD]` (any day of the ISO week; default: next Monday in Madrid). Same digest and page as the fortnight (`FortnightDigest`) with `digest.kind = 'semana'`, slug `proxima-semana-breakbeat-<monday>-<sunday>`, category `article`. It lives on `/blog`, not on `/topreleases`, and does not feed the Temazos 2026 playlist (the tracks are not on Spotify yet). Extra block **«The 20 highlights on the way»** (`digest.picks`, `WEEK_HIGHLIGHTS`), matching the fortnight's top 20 (Narciso's call, 24 Oct 2026). First the tracks of that week saved with «+» by `contacto@eskaladigital.com`; if fewer than 20, the rest of the week. Within each group, votes + plays of the pre-releases rank them; ties go to the earlier release. Frozen when generated; the home page shows those same 20 in that order. Plays and votes are counted from the start, because a pre-release is played and voted before it is out. No comparison with the current week: next week keeps filling up as Beatport announces tracks.

What each list shows (first article, week of 26 Oct 2026: 46 tracks, 29 with the house «+»):

| Block | Shows | Source |
|---|---|---|
| The 20 highlights on the way | 20 of the 29 with the house «+», by votes and plays, with the day | frozen in `digest.picks` |
| Already playing | up to 20, by plays | frozen |
| Most played pre-releases | up to 10 | frozen |
| Most voted before release | up to 10 | frozen (same skips as the Top 100) |
| All-time top stars with music on the way | 8 artists, up to 6 tracks each | frozen |
| Most played artists / Who releases the most / Labels | 8 each | frozen |

**Snapshot, not live (24 Oct 2026, Narciso's call).** The title says «as of today», so the page never recalculates. Fortnight and quarter articles stay live because they rank tracks already out; this one announces what is coming. Plays (`track_play_events`, plays on optimalbreaks.com) and votes («+», `saved_chart_tracks`) are counted by the generator with the same `loadFortnightLive` the fortnight page uses, and stored in the digest with `as_of`. The generator re-launches itself with `--import tsx` to load that TypeScript file. The page prints «Snapshot of <date>». No Spotify or Beatport figures: only plays and votes on this site.

**▶ PLAY NEXT WEEK** queues every track that appears in some list, without repeats and with audio (41 of 46 on 24 Oct). Tracks in no list are only on `/charts?week=<monday>` (yellow button at the end). They are Beatport previews (~2 min) unless the row has `full_audio_url`. The decision of 24 Oct 2026 was to keep it like this: no «all tracks» list in the article. Header figures, the selection and the frozen blocks only change when regenerated: `--semana --forzar --mantener-textos` (same texts, fresh data; e.g. on Thursday before the big Friday).

**Releases of the day (3 Nov 2026).** `/topreleases` has two sections. On top, «Releases of the day»: always today (Madrid), a summary and the covers of the Optimal Breaks selection (the same strip as the article below). The play button queues the whole day, selection first and then the rest; the box only shows the picks. The button to the article `/topreleases/dia/YYYY-MM-DD`. No calendar and no arrows there. Below, «All the releases»: months and seasons. The article is where the day changes: the arrows step one day at a time, and a click on the date (the long one or the one between the arrows) opens the site calendar, a light orange with the days in red (day/month/year in Spanish, month/day/year in English), and where the full list lives, in the same row as a month. The masthead is an article cover (three artworks and the yellow stamp), the H1 is “Breakbeat tracks released on” plus the date, different on every URL. The tab title is “Breakbeat releases of October 30, 2026”. “Today” stays out of that line: the page remains. Two figures sit under it: the selection and the tracks of that day. The name list stays in the share card. The row has play, BPM, key, «+», share, Spotify, TIDAL and Beatport. The article's R and F buttons (admins only) build a video on the same path as a month: first the day's count, then one card per track in the selection (up to 8; if more were saved, those eight are the ones other people have saved most at that moment and, on a tie, the ones played most; Optimal Breaks' own «+» does not count again, nor a marked artist's self-save, nor a private list; if nobody else has saved or played them, name order stays; the article list does not move), then the other covers. The first 3 seconds are a black screen with worn white block letters: “THE / BREAKBEAT / OF THE DAY” and the date (month/day/year). Then the top cover comes in and, under it, the list of the tracks that play (cover, title and artist), and the count. “Out today” only if the reel is generated that same day (Madrid); a past day says “came out on October 30”. No logo there. The close is a centred poster, not a full-screen card, 4 s, and it uses the same tense: hear them all, visit the site, link in bio, send it to whoever plays breakbeat, and the brand. The audio does not open on silence: the top highlight plays from second 0 and covers the black card and the list (15 s when there are several; the whole video when there is only one). The middle ones last 10 s. The last one keeps playing over the other covers and the goodbye (15 s). With 8 tracks the reel is 90 s; with 5, 60. Each card says “the second of the 4 selected”, not “number 2 of the best”, and how many releases it comes from. A ninth stays in the article. The text copied by R puts, in Spanish, one track of the whole selection on each line, with the same icon, and ends with one @ per artist and label of that selection, one per line, when the profile has Instagram. The rest of the day, outside the pick, is not tagged. First come the tracks Optimal Breaks (`contacto@eskaladigital.com`) saved with «+»; then the rest of that `release_date` in published editions. A future day snaps back to today. A shared link uses that day's card (title, summary and covers), not the home card. 5 min cache.

**Day reel: when the selection is longer than 8 (19 Dec 2026; full list 1 Jan 2027).** On 18 Dec the selection was 23 and the video still plays 8. The opening list, each card, the close and the Instagram caption state the day’s total, that we picked 23, that the video plays the 8 most saved and played, and that the full selection can be heard on the site. The Spanish caption names all 23 with 🎧, not only the 8. The English block has no track list. If both languages do not fit, the caption stays in Spanish. After the text come the @ handles of artists and labels from all 23, when the profile has Instagram: a track that does not play is still in the pick. The hashtags stay on the last line.

**Day reel: black covers and missing hashtags (21 Dec 2026).** On `/topreleases/dia/2026-12-21` R painted the covers black and the copied caption ended on @ handles with no hashtags in sight. The Beatport JPEGs were fine. The canvas only draws data URLs from `/api/admin/share-reel-images`; if that API fails, `cover()` fills ink. From that day the API asks for JPEG (not WebP), asks Beatport for 1400, and if a cover comes back empty the browser loads it through `/api/og/image-proxy`. A miss is not kept in cache. The caption puts the @ handles and, under them, the hashtags.

**IG, R and F no longer fail silently (22 Dec 2026).** A failure used to be a two-second ✕, the "copied" text was never checked and a cover that did not load came out black with no warning. Now `copyShareLink` reports whether the copy really happened. An on-screen box (`shareNotice`) gives the reason for a failure or lists what is wrong with the video: missing covers, silent video, text not copied (with a button to copy it), template caption. Requests have a time limit (`shareTimeout`). After a failure, the next press reuses the audio fragments already picked. Each outcome is stored in `player_diagnostics` as `share_video_ok` / `share_video_err`, with no user or IP. Delivery lives in `src/lib/share-track.ts` and all three buttons use it. Details: `docs/REELS_Y_VIDEOS_SOCIALES.md`.

**Day reel rendered by the factory (22 Dec 2026).** On `/topreleases/dia/<day>` the admin has a **FÁBRICA** button next to R and F. It orders the reel from the render queue on the PC: a beat-matched megamix. Each track starts at the fragment the admin picked when saving it; if none was saved, at the highest-energy part (E · Súper template, same tracks, order and timings as the browser reel). The queue picks the order up within a minute and takes about 6. Once the button reads "✓ FÁBRICA", R downloads that MP4. Until then, or if the selection changed after rendering ("REHACER"), R draws it in the browser as before. The PC has to be on and the video is Spanish only. F is unchanged. Next to the MP4, in the reel folder on the PC, the factory leaves `INSTAGRAM.txt` with the post text (same writer and data as R; `?caption=1` on the same route). Table `day_reels` (migration 125), route `/api/blog-reel/dia-YYYY-MM-DD`. Details: `docs/REELS_Y_VIDEOS_SOCIALES.md` (*El reel del día, también de la fábrica*).

**Single-track reel rendered by the factory when the admin saves it (22 Dec 2026).** Days stay on demand, tracks do not: when an admin account presses «+» on a `chart_featured_tracks` row that has a preview or hosted audio, they first pick the 30 s fragment. Cancel does not save. Confirm stores the start, then the save. The render queue on the PC makes the 30 s reel with that fragment (G · Tema template, "Recortes" design: cover with the title in cut-out letters, BPM, label, no musical key) and uploads it to the public `blog-reels` bucket as `tema-<id>.mp4`, about 14 MB (CRF 22). The track's R then downloads that MP4: the fragment is already mixed in. No video, a failed download or a video that is no longer true (the pre-release is out) means R draws it in the browser as before. A pre-release is rendered again on its release day, with the same fragment. The queue reads the admins' recent saves every minute and writes `track_reels` (migration 128, service role only). The start lives in `share_segment_starts` (`featured:<id>`). Route `/api/blog-reel/tema-<id>`. F and the IG story are unchanged. Details: `docs/REELS_Y_VIDEOS_SOCIALES.md` (*Reel de un tema, grabado por la fábrica al guardarlo*).

**Day reel: card, timing and caption (4 Nov 2026; length 6 Nov 2026, then 11 Nov 2026).** The opening is 3 seconds of black, with no ticker, no logo and no “now playing” bar. The type is Bebas Neue (`public/fonts/BebasNeue-Regular.ttf`, SIL licence in `public/fonts/OFL-BebasNeue.txt`); the reel loads it when it renders. Four centred lines, white, heavy and worn. The wear does not move between frames. In Spanish: “EL”, “BREAKBEAT”, “DEL DIA” (no accent, matching the poster) and the date `DD/MM/YYYY`. In English: “THE”, “BREAKBEAT”, “OF THE DAY” and `MM/DD/YYYY`. Then, for 3 seconds, the top cover and the list of the tracks that will play, with “Sharing the N selected”. Each card, when there is more than one, says “This is the second of the 4 selected”: the place is a word (first … eighth) and the figure is how many make the reel. Under that, how many releases that day it comes from. “Out today” only if it is generated that same day in Madrid; a past day says “came out on October 30”, on the closing card too. The close is a centred poster, not full-bleed, for 4 seconds: the question, visit the site, link in bio, send it to whoever plays breakbeat, and the brand. The logo appears only there. The music starts at second 0. Every track plays for the same length, at most 20 seconds, and the video does not run past 2:30 (23 Nov 2026): with 7 or fewer that is 20 seconds each (one track, 20 s; three, 1:00; five, 1:40; seven, 2:20) and only with 8, where 20×8 would pass 2:30, the time is shared equally (18.75 s). The first covers the title card, the list and its own card; the last covers its card and the goodbye. The covers on the goodbye, up to 8, are tracks from that day the account has not saved, and they have no scene of their own. Until 23 Nov, 8 tracks made a 90-second video and 5 made 60. Until 11 Nov 2026 every card was 9 seconds (55 with 5 tracks). Until 6 Nov 2026 it ran 94: a 4-second card, a 5-second list, 15 seconds on each card, a 5.4-second shelf and a 4.6-second goodbye. Instagram’s own Reels guide calls 15 to 60 seconds the sweet spot; 3 to 15 seconds is a one-liner or a trend, and 1 to 3 minutes is a long story. On 6 Nov Narciso asked for the file to close within a minute and to keep 5 tracks. On 11 Nov he asked for 8, at a minute and a half: first and last 15 s, the middle ones 10 s. A video already downloaded stays at 1:34 until it is generated again. To play (6 Nov 2026) the track has to be saved by the Optimal Breaks account. Of those, the video keeps 8 (`DAY_MAX_TRACKS`; 5 until 11 Nov): first the ones other people have saved most and, on a tie, the ones played most. That account's own «+» does not break a tie (every candidate has it), nor does a marked artist's self-save or a private list. If nobody else has saved or played them, name order stays. The article list does not move. A ninth stays in the article and in the caption, not in the video. A track from that day which that account has not saved does not play: its cover, up to 8, can appear on the goodbye. On 6 Nov, PERCYBASS — *Egypt Mess* (Dirty Kitchen Rave) was in that group and not in the five. Percibes was not out that day. The five were AndrewFx — *Infinity (Breaks)*, Orebeat and Xwile — *Deja Vu*, FM-3 and Rhades — *Like It Hot*, Nosk — *Rider*, and Belforg — *We Are One*. The text R copies is not a paragraph: a 🆕, a blank line, one 🎧 per track that plays, another blank line, the ➕ with the day's total and the 👉 telling you to send it to whoever plays breakbeat. Under that, the same block in English. After the text, one @ per line for the artists and labels of the whole selection, including those that do not play: the profile's Instagram if it has one. No profile or no saved Instagram means no @. Day hashtags, five at most, on the last line: `#breakbeat #breaks #ukbreaks #breakbeatmusic #newreleases`. The drawing lives in `src/lib/page-reel-design.ts` (`DAY_TITLE`, `dayPunkTitle`, `dayAudioSlots`) and the font is loaded in `src/lib/page-reel.ts`.

**Months replace fortnights (29 Oct 2026).** From October 2026 the article is one per calendar month: `node scripts/generar-blog-agente.mjs --mes YYYY-MM` (default: current month). `digest.kind = 'mes'`, slug `mes-breakbeat-<from>-<until>`, title «Los más escuchados de octubre de 2026», 20-track live ranking, plays and votes from any date (a pre-release from the end of the month already plays on the site). It is published while the month is still open and has **no** 72 h snapshot: the page stays live (the manual «freeze the tops» still applies). A reel about that article freezes only the article, not the Top 100: `node scripts/top-freeze.mjs freeze-article <slug>` (migration 104, by default until 72 h after tomorrow). Everything except the editorial sentences is live: rankings (`getFortnightLive`) and totals, who released most, labels, sound, debut artists and all-time-top stars (`getPeriodStats` in `src/lib/fortnight-live.ts`, same maths as the generator, 5 min cache), always counting only tracks whose release date falls in the month. The 3–16 Oct fortnight was unpublished and 301s to the October article (`next.config.js`). The home card and `/topreleases` pick the latest fortnight or month.

**On the home page (24 Oct 2026).** Right below the hero, a «● NOW PLAYING — What's playing and what's next» block with two cards that play in place (`DigestTrackStrip`): the **latest fortnight** (latest `quincena-breakbeat-*` slug, live ranking from `getFortnightLive`, links to `/topreleases/<slug>`) and **next week** (latest `proxima-semana-breakbeat-*` slug, **the 20 highlights** from `digest.picks` in the article's order (topped up with the rest of the releases if some are missing or have no audio); release date instead of plays, links to `/blog/<slug>`). The week card disappears by itself after its Sunday and reads «THIS WEEK» from its Monday. With neither article, the block does not render.

### Editorial rule of thumb

If a topic answers **"what is this, who belongs here, where did it happen, when did it happen?"**, it should usually live in the structural sections.

If a topic answers **"how should this be interpreted, why did it evolve this way, what did it feel like, how do two scenes compare?"**, it should usually live in the `Blog`.

This split helps the site feel both like an archive and like a living magazine without mixing both layers on the same page.

---

## User engagement (My Breaks)

**How engagement is measured (Narciso, 30 Dec 2026).** Site conversion is **signing up and voting** tracks. The vote is the «+» (`saved_chart_tracks`); the Top 100 is built from those votes. **Listens** (`track_play_events`) and **listen time** (`user_listen_days.seconds`, from 22 Dec 2026) show whether people also play. **Favorites and hearts barely count** (artist, label, event or Parkineo hearts, saved mixes, seen-live, ratings). Cut of 30 Dec, 21:05: the series has grown (dip 1–20 Dec, peak the week of 21 Dec). December: 17,003 listens, 4,649 «+», 51 h. The contest accounts for about a third of the three figures since 21 Dec; the long rise predates it. GA4 (accepted analytics cookies only, cut 21:11) measures visits: December 1,423 users and 11,313 views; the user peak is still October; December recovers November. Spec: [`docs/USER_ENGAGEMENT.md`](docs/USER_ENGAGEMENT.md).

### Pig comic (`/comic`)

Video episodes in Spanish and English. Each entry lives in `COMIC_EPISODES` (`src/content/comic.ts`): file base per language, title, duration, track and synopsis. Videos and posters are **not** in the repo: public Supabase bucket `comic`, `videos/<base>[_vertical].mp4` and `posters/<base>[_vertical].jpg` (eight files per episode). New episode = upload the eight files + one entry at the end of the list. Rendered by `ComicPlayer`. Latest: **Winter Festival** (21 Dec 2026, 113 s, Kritycal System — *It Up Wonderful*). Comic and section-guide videos are not behind the guest play gate.
### "How does this page work?" videos (section guides)

Yellow strip at the top of each section landing page: a comic character explains the page in about 30 s. List in `src/content/section-guides.ts`, strip in `SectionGuide.tsx` (layout), full list at `/channels#secciones`. Files in the `comic` bucket under `secciones/`; uploaded from the Video Factory. A video shows once its horizontal poster exists.

14 were published on 22–23 Oct 2026. On 22 Dec 2026 the remade Tracks and Releases videos went up, and all 14 were audited against the site: Top, Parkineo and My account are outdated and have been commissioned again, plus three new ones for Contest, Top Users and Vote your 20. Those three already have an entry with `draft: true`: nothing shows until the files are uploaded, `host` and `seconds` are filled in and the flag is removed. The strip is no longer hidden on `/votatus20` for a locked account.

Since 22 Dec 2026 the site no longer says "no votes": every «+» is a vote. The Top share image (`public/images/opengraph/sections/top100.png`) still carries the old line.

### Guests cannot play (21 Dec 2026)

Without a session you can browse but not play or save. Every play entry calls `guestPlaybackDenied()` (`src/lib/saves-gate.ts`) inside the click; guests get `GuestPlayNotice` (sign up / sign in, back to the same page). Shared links still show "tap to listen"; the tap opens the notice. Rule: `reproductor-exclusion-audio`.
### Saves gate — 20 tracks in the last 30 days (21 Dec 2026)

A signed-in account needs **20 saved tracks in the last 30 days** (rolling window). Below that, the site is shaded with a banner to **`/votatus20`**: the ballot box. It is the whole published catalogue (store and YouTube, 29,450 tracks), not the Top 100, so votes do not pile up on the same songs. Random order fixed per account, batches of 50 with "load more", no artist twice in a batch, no ranks or counts, without tracks already saved. Era, scene (country of the artist or label profile) and format filters are all on by default, plus a search box by artist, label or title. `/topalltimes` is unchanged. The contest vote needs the same. Self-votes do not count (22 Dec 2026): for an account with a claimed artist profile, a save on a track that credits it stays in My Tracks but does not add to the 20 (claim only, not editorial marks; `loadOwnGateSaveIds`). The "My Breaks" dropdown shows the account's saves in the window and its tier among voters (Top 5 / 25 / 50 / 75 %, `GET /api/vote-standing`). The tier counts at most 5 saves per day and leaves admin accounts out of the base, so a bulk dump does not climb. In the last week before dropping below 20 it warns ("Without new votes you drop below 20 in N days"). Below sits the monthly goal, "voted on N of 6 days", with no prize attached. A separate **`/[lang]/topusers`** league ("Top Users", 22 Dec 2026, `GET /api/top-users`, migration `123_user_league_data.sql`) ranks active accounts over the Madrid calendar month (it closes on the last day, starts from zero on the 1st and there is one winner per month, first place, with a prize; the final table of each month is stored by migration `124_user_league_months.sql`; at the top of the page a "Winner of the month" registry by year shows each winner's name and winning total, and the prize cover in the square when that month has one, named by hand with `scripts/top-users-winner.mjs` after the closed table is reviewed, migration `125_user_league_winner.sql`; next to it, the prize of the month in play, `LEAGUE_PRIZES`: in December 2026, a CD given by DJ Žaibas; in January 2027 (Narciso, 30 Dec 2026), the Andalusian Heart T-shirt given by Ceceo; under `#premios`, "Upcoming prizes", `LEAGUE_UPCOMING_PRIZES`: a generated photo of DJ Karpin with the winner (he gave permission; a real photo if they ever meet; the card says it is a joke) and, until January is in play, that T-shirt) (admin, collaborator and claimed-artist accounts excluded) across 7 capped 0–10 facets (Loyalty, Votes, Listening, Time, Taste, Up to date, Sharing) combined into a weighted Total (from 27 Dec 2026: Votes 25%, Loyalty 20%, Time 15%, Sharing 15%, Listening 10%, Up to date 10%, Taste 5%): the Top 15 shows the profile name of each account that keeps its public list on (`profiles.is_tracks_public`; otherwise "Anonymous user"), scores of other accounts are hidden (`?`) and each signed-in user sees only their own scores. An admin or collaborator account sees every name and the scores of the Top 15 (collaborators from 27 Dec 2026; they still do not compete). Each column has an `i` button that says what it measures and how much it weighs, without the exact formula, and a "How to earn points" block under the table explains how to score in each one and shows the weighting. Notes: `docs/VOTOS_GAMIFICACION.md`. Details: `docs/USER_ENGAGEMENT.md` (*Saves gate*).


Logged-in users get **My Breaks** (`/[lang]/dashboard` as overview + dedicated pages under `/[lang]/mi-cuenta/<slug>`): favorites, attendance, saved mixes, **saved chart tracks** (`/mi-cuenta/tracks`), **Soulmates** (`/mi-cuenta/almas-gemelas`), and **star ratings only for real-world experiences** — **artists** (seen live) and **events** (went there). Labels, mixes, etc. use **favorites/saves only** (no 1–5 stars).

**Reference:** [`docs/USER_ENGAGEMENT.md`](docs/USER_ENGAGEMENT.md). **DB:** migration **`032_event_ratings_attendance_fields.sql`** for extra `event_ratings` fields; migrations **`053_saved_chart_tracks.sql`** + **`054_saved_chart_tracks_beatport_top.sql`** for the polymorphic saved-tracks table (`chart | featured | vinyl | beatport_top`, plus `canonical_url` + `snapshot` columns so the artist/label **Beatport Top 10** can be saved cross-source with a single URL-based canonical key). Migration **`056_community_top_and_soulmates.sql`** adds **`profiles.is_tracks_public`** (default `TRUE`; users who set it to `FALSE` are excluded from **Soulmates** affinity matching and from **Community Top** aggregates) plus **`idx_sct_created`** on `saved_chart_tracks.created_at`. Migration **`064_breakbeat_profiles_rls.sql`** enables **owner-only RLS** on **`breakbeat_profiles`** (Breakbeat DNA on the dashboard overview): `authenticated` may SELECT/INSERT/UPDATE/DELETE only `auth.uid() = user_id`; **`anon` has no grants**; DNA is **not** public (unlike the shareable My Tracks list).

**Top Optimal** (`/[lang]/topoptimal`; `/charts` only links there): **one page with two tabs**, not a landing page with buttons (22 Dec 2026: every extra click loses people). It opens on **Current** (rolling last 90 Madrid days, `days=90`) already loaded; **All-time** swaps the view in place, with no navigation. The tab rewrites the URL with `history.replaceState`: Current = `/topoptimal`, All-time = **`/topalltimes`** (published URL; opening it directly lands on the All-time tab). `/topactual` redirects to `/topoptimal`. On desktop the page is `max-w-6xl` (1,152 px), wider than `/charts`: at 896 px each row's title was cut and the credit wrapped to three lines next to the button bar. The visible tab is read live; the other one is fetched in the background through the CDN (`cached=1`, 5 min) so the switch is instant and each visit does not run the count twice against the database. `CommunityMonthlyTop.tsx` calls **`GET /api/public/charts/community-monthly`** (`limit` up to 100; the page requests 100; the Current tab adds `days=90`). Both tabs sort the same way: unique fans → saves → plays as tie-break. Ranking of **"+" saves** in My Tracks — same pass for **top 100 tracks** and the **artist board** (API top **50**; heading stays «Top 10»; first 10 rows, **Load more** / **Show less**). On the track list the rank is its own left column, a yellow square. The row does not show the save count (21 Oct 2026). Artist rows use **NUEVO** / **▲** / **▼** / **═**: the **list is live** (ranks move with each save); the **variation compares now vs exactly 7 days ago** (rolling window, same time of day, reconstructed from `created_at`, no snapshot table — the window is always the same length and nothing resets on Monday; a weekend overtake keeps its ▲/▼ for a full week). *Changed 8 Oct 2026: it used to compare against the previous ISO Monday, so the window stretched from 7 to 14 days depending on the weekday and the page could not say what period the arrow covered.* `X sem.` = consecutive weeks **on the board**, not at that rank; the #1 only also gets **weeks at #1** plus a one-line editorial headline. Canonical dedupe as the admin Tracks dashboard; tracks sorted by **unique users → total saves → play count → most-recent save → alphabetical**. Source-row lookups **must** use chunked `.in()` (`IN_CHUNK = 200` in `community-monthly/route.ts`, same idea as `/api/public/user-tracks`): one giant `.in('id', …)` on New Releases drops metadata and silently drops saves that have no `snapshot`. The slug `community-monthly` is preserved for compatibility (was monthly until April 2026). A remix save also credits the **remixer** (`mix_name` / Beatport `remixers[]`, `src/lib/remixer-credits.ts`); the **track** Top 100 stays one row per song. The **printed credit** is the union of every source that shares the canonical URL (the first, thinner save no longer hides a later collab) plus the remixer parsed from `mix_name`. Under each artist those names always print, including when the track is only by that artist (3 Nov 2026: *Trappin* showed only Paket; *JOKER* and *Fine Day* showed only the label). **Self-credits:** an **editorially marked** account (`editorial_artist_marks`), an **approved claim** (`claimed_by`) or a **family mark** does not add credits to *that* name on the artist board (the board stays ranked by **songs saved**) and does not raise that song on the public track Top 100 (6 Oct 2026). My Tracks keeps the «+». A save of someone else's track still counts. **Label mark** (`editorial_label_marks`): that account’s saves of that label credit **nobody** on the artist board (My Tracks + track Top 100 unchanged); collabs on **other** labels still count. Bookings stay on claim + `accepts_bookings`. After a mark, leftover `N saves · M fans` are **other** users (often the editorial login), not a broken skip — Afghan Headspin, 25 Aug 2026 (24 self-saves skipped); DKR dump 26 Aug; **who still lifts them after both marks:** J-Break 26 = Optimal Breaks 19 + Afghan 5 (non-DKR) + jennie 1 + Mestas 1; Afghan Headspin 21 = Optimal Breaks 17 + Mestas 3 + jennie 1. Marks + emails: [`docs/USER_ENGAGEMENT.md`](docs/USER_ENGAGEMENT.md) (*Editorial marks in production*). Migrations **`070`** / **`071`**. The artist page shows that same line (`N saves · M fans · K tracks`) under the name, with the same skips (`getCommunityArtistBoard`, 5 min cache); it is not the star counter. Detail: [`docs/USER_ENGAGEMENT.md`](docs/USER_ENGAGEMENT.md) (*Community Top* → *Artist board — weekly movement*).

**Soulmates** (`/[lang]/mi-cuenta/almas-gemelas`): **`GET /api/breakbeat/soulmates`** (authenticated cookie session) computes **Jaccard similarity** over canonical keys vs other users who opted in; returns top matches plus cross-user recommendations. A **marked, claimed or family** account does **not** put those credited tracks in *their* Jaccard set, and the same «+» does **not** raise the public track Top 100. My Tracks still keeps them. An **approved claim** puts a red tape across the top of that card (links to the artist page). If the profile name is not the artistic name, the tape says who they are in yellow. An editorial or family mark does not. Toggle **public list for Soulmates / Community Top** on `/mi-cuenta/perfil`.

**Public shared tracks page.** Every user can copy a public URL from `/mi-cuenta/tracks` (🔗 COMPARTIR button) that points to `/[lang]/u/<userId>/tracks`. Third parties can browse, sort, filter and play that list but cannot edit it; their own SAVE button adds tracks to **their** list (and shows a sign-up modal when logged out). Backed by `/api/public/user-tracks` using the service-role Supabase client to bypass RLS for read-only.

**Per-track sharing.** Every row on chart, saved-tracks and Beatport Top 10 lists carries a per-song `TrackShareButton` (🔗) that copies a URL of the form `/charts?week=…&play=<chart|featured>:<uuid>` or `/<artists|labels>/<slug>?play=beatport:<beatportId>`. Opening that URL lands on Optimal Breaks with the **"TAP TO PLAY" modal** armed on that song (one tap plays it — shared links never autoplay, product rule Sep 2026) and the preview card (artwork + title) rendered on social media via server-side OG overrides. Details in *[Per-track sharing](#per-track-sharing-open--tap-to-play-on-optimal-breaks)* and `docs/USER_ENGAGEMENT.md`.

**Admin Tracks dashboard.** `/[lang]/administrator/tracks` aggregates saved-track stats (top tracks, labels and artists) across **all users**, applying the same cross-source canonical dedupe as the user UI so a track saved from both "40 Breaks Vitales" and "New Releases" counts once. The same figures (rankings, source split, last 7 days) are the **Guardados** tab on `/[lang]/administrator/stats`. Raw «+» counts include editorially marked accounts; the public Top 100 still skips self-credits. Source: `/api/admin/tracks/route.ts`.

**Admin Escuchas** (`/[lang]/administrator/escuchas`, admin only): the Awards board counted from `track_play_events` (logged since 6 Oct 2026). The home tile **Escuchas** is `count(*)` of every row (`/api/admin/stats`); the page KPI is the open cut. Same blocks and categories. Axis **Año de la escucha** is the play’s UTC year. In public mode a marked, claimed or family account’s own listen does not credit them on producer, label, country or Breakthrough, and it does not raise the track total. Raw mode still shows it. The volume of those accounts (saves and listens, on their name and on a marked label) is the admin page `/administrator/trampas`. Each card also shows what share of that name’s published tracks they voted or listened to. Anonymous plays add to the total and not to the listener count. Spec: [`docs/USER_ENGAGEMENT.md`](docs/USER_ENGAGEMENT.md) (*Admin Escuchas*). API: `GET /api/admin/escuchas`.

**Admin Awards** (`/[lang]/administrator/awards`, admin only): internal BreaksPoll desk. A vote **is** a «+» in `saved_chart_tracks`. The home card **Saved Tracks** is `count(*)` of every row (4 Oct 2026: **4418**). Awards opens on the **current year**, axis **release**, mode **public**, so **Votos** is only that cut (public lists, tracks released that year) — a lower number is the edition, not a lost vote. **Todos los años** is the hydratable public total; **Crudo** adds private lists. Tracks follow the public Top 100 (self-votes count). Artists, labels, countries and Breakthrough use the artist-board skips. Breakthrough is a new artist: `artists.founded_year` (first real release, not the earliest catalogue credit) is the edition year or the year before (2026 → 2025 or 2026), then at least 2 credits in the cut. No `founded_year` means they stay out. A blank previous year does not make a veteran a breakthrough. The board is five blocks: **Internacional** (track, remix, producer, label, breakthrough), **España** (artist, label, track), **Reino Unido**, **Estados Unidos**, **Resto del mundo** (artist and track each). UK is ficha country `GB` (`UK` and compounds such as `AU/UK` count). The United States is ficha country `US` only; Canada, Mexico and Brazil are rest of the world. Rest of the world is a ficha with a country that is none of Spain, the UK or the US; a track lands there only if it is not already Spanish, British or from the US. No country stays in coverage. There is no UK, US or rest-of-world label prize. Nominees play in place (full audio, then sample, then YouTube under the tapped row). Spec: [`docs/USER_ENGAGEMENT.md`](docs/USER_ENGAGEMENT.md) (*Admin Awards*). API: `GET /api/admin/awards`.

**Collaborator contributions.** `/[lang]/administrator/colaboradores` (admin sidebar) tallies what each `collaborator` confirmed in the editorial chat and what is still in the catalogue: new tracks, mixes and events count; an update of something that already existed, a failed confirm, or a row deleted afterwards does not. A **claimed** artist (`artists.claimed_by`) whose account is also `profiles.role = collaborator` shows the public stamp **Artista colaborador de Optimal Breaks** on `/artists/[slug]` and on the `/artists` cards (large, compact and list). The page only receives that boolean; `claimed_by` stays on the server. An admin claim does not get the stamp. Cache window: ≤ ~5 min. Spec: [`docs/ADMIN_CHAT_CAPTURA.md`](docs/ADMIN_CHAT_CAPTURA.md) (*Aportación de los colaboradores*).

**Admin Users.** `/[lang]/administrator/users` lists Auth + profile accounts. Clicking Favorites / Mixes / Tracks counts opens `AdminUserEngagementDrawer`. Track rows use the same internal `?play=` URLs as share/player: a **Beatport Top 10** save goes to `/[lang]/artists|labels/<slug>?play=beatport:<id>` (never Beatport.com). Search matches **email, display name and username**; clearing the field reloads the full list immediately (debounce + ignore stale responses). Spec: [`docs/USER_ENGAGEMENT.md`](docs/USER_ENGAGEMENT.md) (*Admin users*).

---

## Tech Stack

- **Framework**: Next.js 14 (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS 3.4 + custom CSS variables
- **Database**: Supabase (PostgreSQL) + Row Level Security
- **Storage**: Supabase Storage (public bucket `media` for content images — see below)
- **i18n**: Custom middleware with `/es` and `/en` prefixed routes + hreflang tags; navigating between locales **remounts** the `[lang]` layout (including **`LazyDeckAudioProvider`**) so playback does not bleed across languages once the audio engine is loaded
- **Analytics**: Google Analytics 4 via **`@next/third-parties/google`** (`GoogleAnalytics` component, **`next/dynamic` `ssr: false`**) + **Consent Mode v2** aligned with `CookieBanner` (see [Analytics (GA4)](#analytics-google-analytics-4))
- **Audio**: Web Audio API with scratch simulation; **`DeckAudioProvider`** is **lazy-loaded** on first Play (or when resuming an active session) — see [Global audio system](#global-audio-system-lazydeckaudioprovider--deckaudioprovider)
- **Fonts**: Self-hosted via **`@fontsource`** (no Google Fonts CDN). **Critical path:** Unbounded **latin** 700/900 + preload of the **900** `.woff2` (home H1 / LCP). **Deferred:** Special Elite, Courier Prime, Darker Grotesque, Unbounded 400 via **`DeferredFonts`** (`requestIdleCallback` / timeout). See [Performance & Core Web Vitals](#performance--core-web-vitals)

---

## Analytics (Google Analytics 4)

Optional measurement ID (public env var, safe in the browser):

- Set **`NEXT_PUBLIC_GA_MEASUREMENT_ID`** to your GA4 measurement ID (format `G-XXXXXXXXXX`) in `.env.local` and in **Vercel → Project → Environment Variables** for Production/Preview. If unset, no GA scripts load.

Implementation:

- **`src/components/GoogleAnalytics.tsx`** — loads **`GoogleAnalytics`** from **`@next/third-parties/google`** (official Next.js integration: gtag.js + automatic **page_view** tracking on App Router navigations). A small inline **`Script`** runs first to set **Consent Mode v2** defaults (`analytics_storage` and ad-related flags **denied** until the user accepts analytics cookies). **`/[lang]/administrator` sends nothing to GA4** (`ga-disable-<id>` in `[lang]/layout.tsx`, including client navigations): those hits are the editorial desk.
- **`src/components/CookieBanner.tsx`** — persists choices and dispatches **`ob-cookie-consent`**; `GoogleAnalytics` listens and calls **`gtag('consent', 'update', …)`** when analytics is granted or revoked. Loaded with **`next/dynamic` (`ssr: false`)**; mounts as a **bottom bar** after LCP (waits for `largest-contentful-paint` via `PerformanceObserver`, max ~4.5 s) so it does not compete for LCP on first paint.

CSP in **`next.config.js`** already allows `googletagmanager.com` and `google-analytics.com` in `connect-src` / `script-src` as needed. SoundCloud’s hidden player also needs `https://w.soundcloud.com` on both, and `https://api.soundcloud.com` on `connect-src` — see [How songs enter the catalogue](#how-songs-enter-the-catalogue).

---

## AI prompts and agents (OpenAI)

System prompts for **artist**, **label**, **event enrichment**, and the **admin conversational agent** live under **`scripts/prompts/*.txt`** (versioned in Git; not stored in Supabase). **`OPENAI_MODEL`** and **`OPENAI_API_KEY`** (and optional **`SERPAPI_API_KEY`**, **`OPENAI_VISION_MODEL`**, **`OPENAI_CHAT_MODEL`**) are set in **`.env.local`**; temperature, `max_tokens`, tools, and JSON user instructions are defined in code per route or script. Admin chat (tool-calling + confirm before write) + poster OCR: [`docs/ADMIN_CHAT_CAPTURA.md`](docs/ADMIN_CHAT_CAPTURA.md).

**Central index (all prompt files, defaults per flow, related APIs):** [`docs/AI_PROMPTS_AND_AGENTS.md`](docs/AI_PROMPTS_AND_AGENTS.md).  
**Artist agent (batch, admin API, commands):** [`docs/ARTIST_AI_AGENT.md`](docs/ARTIST_AI_AGENT.md).  
**All Markdown docs (map + audit):** [`docs/README.md`](docs/README.md).

---

## Images & cards

**Full guide (WebP, `public/images` vs Supabase, pitfalls):** [`docs/IMAGES_AND_WEBP.md`](docs/IMAGES_AND_WEBP.md).

Listings and detail pages use a shared **`CardThumbnail`** component (`src/components/CardThumbnail.tsx`):

- **`image_url`** on artists, events, labels, scenes, mixes and blog posts can point to any HTTPS image (e.g. Supabase Storage public URL or external CDN).
- **Artists only:** **`displayArtistImageUrl(slug, image_url)`** (`src/lib/artist-public-portrait.ts`) prefers remote HTTPS, then **editorial** portraits from **`data/artist-public-portrait-map.json`** + `public/images/artists/*.webp`, then a DB value already under **`/images/artists/`**. If still nothing usable, the thumbnail uses a **branded punk fallback** (`onError` also falls back if a remote URL breaks).
- Other entities use **`displayImageUrl()`** (`src/lib/image-url.ts`): **only** paths under **`/images/`** (static `public/` assets) get `.jpg`/`.png` → `.webp` substitution. **Supabase Storage URLs are used exactly as stored** — the object must exist at that path (do not rely on the client renaming `.jpg` to `.webp`).
- If `image_url` is empty (non-artist paths), a **placeholder** (diagonal stripes + initials from the title) keeps the layout consistent.
- **Home** `ArtistCard` / `EventFlyer` include the same thumbnail strip.
- **Blog post** pages show a wide hero image under the title when `image_url` is set (or placeholder if not).
- **Responsive**: grids stack to one column on small screens; flyer-style hover tilt is limited to `sm:` and up to avoid awkward touch behaviour.
- **Hover groups:** when a parent uses Tailwind **`group/link`** (e.g. event cards in `EventsExplorer`), pass **`groupHoverGroup="link"`** on **`CardThumbnail`** so poster zoom uses **`group-hover/link:`** and stays in sync with the footer strip.

### Directory listing views (Artists, Labels, Events, Scenes, Mixes)

When Supabase returns rows, these five sections use **client components** that offer three layouts (toolbar top-right on Artists next to search; top-right on the others):

| Mode | Behaviour |
|------|-----------|
| **Large** | Spacious grid (or flyer-style cards for events and mixes). |
| **Compact** | Dense multi-column grid — **default** on first load (choice is not persisted in URL or `localStorage`). |
| **List** | Horizontal rows with a small square thumbnail. |

Shared UI: `src/components/ViewToggle.tsx`. Per-section explorers: `ArtistsExplorer`, `LabelsExplorer`, `EventsExplorer`, `ScenesExplorer`, `MixesExplorer` in `src/components/`. Labels for the buttons live under each section in `src/dictionaries/en.json` and `es.json` (`view_large`, `view_compact`, `view_list`).

**Mixes (`MixesExplorer`, `/[lang]/mixes`):** a session video is **not hosted on this site**. YouTube or SoundCloud serves it; the row only stores the link and embeds the player. If someone sends the file, upload it to an unlisted YouTube video. It does not go in `private/music` or `/api/audio` (that path is the MP3 of a single-track exclusive; see *Hosted full tracks*). Filters by **year**, **platform** (YouTube, SoundCloud, …), and **text search** on title + artist. Each year paints the first **`MIXES_PAGE = 24`** cards; the rest arrive via «Ver más» (+24). Slices only grow — changing filters does not reset them, so `#mix-<id>` is not pushed back off the page. That deep-link clears filters, raises the year’s slice to `max(24, index+1)`, then waits one frame plus **160 ms** before scrolling (if the card is not in the DOM yet, the scroll is skipped). **YouTube and SoundCloud do not mount an iframe on scroll:** poster + play, iframe only on click (`LazyYouTubeEmbed`, `LazySoundCloudEmbed` with `auto_play=true`). An `IntersectionObserver` mount piled up dozens of iframes and closed the tab on mobile. A mix with `audio_url` (or an `.mp3` in `embed_url`) plays through the global engine; a failed URL shows «No se pudo cargar este mix. Pulsa ▶ para reintentar.» and ▶ calls `playMix` again. Each heart reads the shared `useFavoriteToggle` store: one `saved_mixes` query per logged-in visit, not one per card.

**YouTube cards — poster facade + proxied thumbnail (`LazyYouTubeEmbed` in `src/components/YouTubeEmbed.tsx`):** YouTube cards do **not** auto-mount the player. Each card shows a **poster** (the video thumbnail) with a red play button, and the heavy `youtube.com/embed/…` iframe mounts **only when the user clicks play** (then `autoplay=1`, exclusive via the play coordinator). This is deliberate and **must not regress to auto-mounting many iframes at once**:

- **Why no auto-mount:** mounting ~10 YouTube iframes simultaneously (e.g. a year section full of YouTube sessions at the top of the list) froze the page, especially on networks/adblockers that block `i.ytimg.com` — each iframe hung waiting on Google's image CDN. Click-to-play means at most one iframe is mounted at a time.
- **Why the thumbnail goes through a proxy:** the poster image is requested from **our own domain** via **`/api/og/image-proxy?src=…`** (server fetches `https://i.ytimg.com/vi/<id>/hqdefault.jpg` and re-serves it). Loading `i.ytimg.com` directly from the browser leaves the poster **black** on corporate proxies / privacy extensions (uBlock EasyPrivacy, Brave Shields, Acttax SSL inspection…) that treat `ytimg.com` as a tracker. The proxy host allow-list lives in `src/app/api/og/image-proxy/route.ts` (`i.ytimg.com`, `img.youtube.com`). If the proxy still fails, the poster falls back to a **striped placeholder with the mix title** legible.
- **`autoplay` prop bypasses the facade:** rows that already have their own ▶ button (`/charts` vinyl, **My Tracks**, **Community Top**) and the global search (⌘K `?play=1` deep-link) pass `autoplay`, which mounts the iframe immediately — those flows are unchanged.
- **Local dev caveat:** on `localhost` the proxy runs inside your own network, so if that network blocks `i.ytimg.com` the poster shows the striped placeholder locally; it renders correctly in production (Vercel egress is not blocked). Test posters on the deployed site, not local.

DOM order follows **newest publication years first**.

**Sessions per event + one URL per set (29 Sep 2026):** `mixes.event_id` (migration **`083_mixes_event_id.sql`**, FK to `events`, `ON DELETE SET NULL`) ties a set to the edition where it was recorded. Why: festivals pull searches like «sesión olibass 2026 verano godino vs paket», so each festival page, each edition page and each set must land them.
- **Event page (`/events/<slug>`):** «Sesiones de …» block (`MixSessionGrid`: same large / compact / list toggle as `/mixes`, **compact by default**, click-to-play), a «▶ N sesiones» pill in the hero, an FAQ entry, and one `VideoObject` / `AudioObject` per set in the JSON-LD with `recordedAt` → the event. Festival and edition pages use the same grid.
- **Festival and edition pages (`/festivals/<slug>`):** sets grouped by event + FAQ.
- **Set page (`/mixes/<slug>`):** title = artist + «Sesión» + event + year (+ season label if the edition defines `seasons`), player, artist links, links to event, edition and festival (only pages that are published), other sets of the same event. In the sitemap. `/mixes` titles link here.
- **Downloadable MP3 (30 Sep 2026):** when a promoter or artist gives permission, the set's MP3 is uploaded as an asset of the GitHub release **`sesiones-descarga`** (`optimalbreaks/optimalbreakswebsite`; up to 2 GB per file, free bandwidth, served as attachment) and its URL goes in **`mixes.download_url`** (migration `084`). Every button points to our own URL **`/descargar/<slug>.mp3`** (`src/app/descargar/[file]/route.ts`, 302 to the GitHub asset; the file never goes through Vercel; share that URL, not the GitHub one). The field is also in the admin mix form. Not in Git, `public/`, `private/music` or Supabase Storage (the project's upload cap is below a one-hour set). Not `audio_url`, which switches cards that already have video to the native player. A session with a hosted MP3 always plays that file, even when YouTube or SoundCloud also exist (13 Dec 2026); the card does not open those pages. On its page: the red «Play» button beside «Download set as MP3» points at `/descargar/<slug>.mp3?play=1` (ranged audio; the bare 302 is a download and iPhone will not play it) without filling `audio_url`. Originals stay in `music/dowload_mixes/` (gitignored). A WAV is encoded to 320 kbps MP3 before upload; the WAV is not published. Live: Afghan Headspin and Neva vs Tilla Pink (Olibass Open Air 2026).

  **The button sits on the video, in these three places. All three, every time** (`MixDownloadStrip`, directly under the player; only when `download_url` is set):

  1. **The video on the festival page** — the «Sessions» block on `/festivals/<slug>`. The edition page and the event page use that same video, so the button is there too.
  2. **The video on `/mixes`** — on every card in the list.
  3. **The set's own URL** — `/mixes/<slug>`, under the video («Download set as MP3»).

  On `/mixes` only, there is also a «⬇ MP3» badge on the poster, a yellow banner at the top and a «Downloadable» chip. Those help people find the sets; they do not replace the three buttons.
- **IG story on `/mixes/<slug>` (admin and claimed artists):** next to LINK, admins and accounts with a claimed artist profile see an **IG** button (`ShareButtons` `storyPlay="mix:<slug>"`). It copies the page link and shares (mobile) or downloads (desktop) a 1080×1920 PNG from `/api/og/story?play=mix:<slug>`: on SoundCloud the track cover (`mixes.image_url`); on YouTube the artist portrait (`artists.image_url`, else the mix thumbnail). Under it: artist, festival, edition (only for named editions), event date and venue · city. With `download_url` it adds a red «DISPONIBLE PARA DESCARGA · MP3 · GRATIS» stamp over the image and the footer says «free download via the link». That story is cached 5 min (track stories stay at 1 day), so the stamp appears on the next story after the MP3 is added. Streaming exclusives (`full_audio_url` with no download) are heard and not downloadable: their story has no stamp. The download case (*Gone Gone Gone*) has no stamp on the story either; the WAV and the MP3 come from the article.
- **Reel «R» and Facebook video «F» (admin and claimed artists, Oct 2026):** next to **IG**, `TrackShareButton` shows two more buttons for admins and for accounts with a claimed artist profile (`artists.claimed_by`). A normal user does not see them. After **F**, only the admin sees a red circle with a white **X** (same size as Spotify / TIDAL / Beatport): it asks for confirmation and removes the track from the site (`POST /api/admin/remove-track`); the row disappears without a reload and, if that track was playing, it stops. A Beatport track is left discarded in the import queue so the daily pass does not publish it again. Top 100, each New Releases week header and the blog stay admin-only. **R** renders a 30 s **1080×1920** MP4 (Instagram Reel) and, on mobile, turns into **↗** — a second tap opens the share sheet (the render outlives the user-gesture window). **F** renders the same design as a **1920×1080** MP4 (Facebook) and always downloads it. When the track has a store preview or a hosted full file, **IG**, **R** and **F** first ask which 30 s to use (`AudioSegmentPicker`; 15 s until 24 Oct 2026 — Instagram allows reels up to 3 min, 60 s was ruled out for render time on iPhone and copyright muting) and embed that fragment (AAC, same start for all three). **IG** is then an MP4 of the story frame (`/api/og/story?audio=1`, no sticker warning). Without a preview, **IG** stays the PNG with the warning and **R**/**F** stay silent. Both copy the track link. The video is drawn and encoded **in the browser** (`src/lib/reel-renderer.ts`: Canvas 2D + WebCodecs H.264 + `mp4-muxer`, MediaRecorder fallback) from `/api/og/story?…&format=json` (same data as the Story PNG, plus `bpm`, artwork as a data URL); no server rendering, no per-video cost, no Runway. Text is always English; the animation pulses at the track BPM; the vertical layout sits inside Instagram's safe zone (scale 0.8, centred frame) and carries «LINK IN BIO» (Reels have no link sticker — share the reel to Stories for that), the horizontal one «LINK IN POST». If the official track is in Instagram or Facebook's library, mute this audio and add the official one so the artist is credited. If it is not there, publish with this fragment. On an exclusive (`full_audio_url`: Kritycal System, Woter…), the sleeve carries a yellow banner in the centre, **FULL TRACK / FREE STREAMING ON OUR SITE** (Spanish: **TEMA ENTERO / GRATIS EN NUESTRA WEB**), for the whole video, and the closing stamp says **FREE FULL TRACK**. The copied caption says the same: the whole track is on the site, free, not a preview. A blog article whose playing track is an exclusive (album mould) shows a **FULL TRACK · FREE ON OUR SITE** sticker over the player; without a Beatport release it says PLAYLIST, not ALBUM. The download gift says **FREE DOWNLOAD ON OUR SITE** (7 Nov 2026). Every **R** caption (Instagram) also asks, just before the link, to hit the send button and pass the reel to friends. Full guide: **[`docs/REELS_Y_VIDEOS_SOCIALES.md`](docs/REELS_Y_VIDEOS_SOCIALES.md)**.
- **Event structured data (Search Console, 30 Sep 2026).** Google flagged `image`, `performer`, `description`, `offers` and `endDate` as non-critical. They came from thin `Event` nodes: editions inside `/festivals/<slug>`, upcoming events on `/organizations/<slug>`, and each set's `recordedAt`. Festival and promoter pages now use `agendaEventJsonLd` (`src/lib/seo.ts`), the same block as the event page: poster (or the site OG image), a description (the page's, or one built from date, venue, city and lineup), `endDate` (end date or the same day), `offers` (tickets, website, or the event page itself) and `performer` (lineup, or the promoter when there is no lineup). A set's `recordedAt` is no longer an `Event`: it points at the event page's `@id`. An event with neither lineup nor promoter can still lack `performer`.
- Shared logic in **`src/lib/mix-sessions.ts`** (`loadMixesForEvents`, `mixMediaJsonLd`, `extractYouTubeId`). Cards: `MixSessionGrid` / `MixSessionPlayer` exported from `MixesExplorer`.
- **How to tag a set:** JSON batch `event_slug` (`run mixes-file`; the script resolves `event_id`, and a row without `event_slug` keeps the one already saved), admin mix form «Evento», or the admin chat `stage_upsert_mix` with `event_slug`.

**Festival › Edition › Event (29 Sep 2026).** Three levels, all in `src/lib/event-series.ts`:

| Level | What it is | Config | URL |
|---|---|---|---|
| **Festival** | The brand | `FESTIVAL_BRANDS` (`raveart`, `olibass-music-festival`, `heat`) | `/festivals/<slug>` |
| **Edition** | The recurring format | `FESTIVAL_SERIES` (Raveart Summer / Winter / Retro Halloween, `olibass-open-air`, `olibass-snow-edition`…) | `/festivals/<slug>` |
| **Event** | The dated night with its poster and sets | `events` table | `/events/<slug>` (unchanged) |

- Festival and edition pages publish with ≥ `MIN_SERIES_EDITIONS` (2) events. An edition below the threshold has no page yet but still shows inside its festival page (anchor `#edition-<slug>`).
- Single-format brands (Híbrida Fest, Dreambeach, Oshun…) are **not** in `FESTIVAL_BRANDS`: that `/festivals/<slug>` page **is** the festival. Each dated night is an **event**, even if the promoter calls it «edición». Copy on that page says events/dates, not editions. One-off club nights with no recurring brand belong to no festival.
- **HEAT** (Paris 15, Málaga; 30 Sep 2026) is a festival with three editions: `heat-opening`, `heat-temporada` (any other night with «HEAT» in its name) and `heat-closing-boiler-xl` (already published URL, kept). Brand page: `/festivals/heat`.
- A brand slug must never equal an edition slug (both share `/festivals/`). Olibass: the brand kept `/festivals/olibass-music-festival` (already indexed); Open Air moved to `/festivals/olibass-open-air`.
- `/festivals` is **not alphabetical**: brands with an upcoming date first (soonest next), then the rest by most recent event. With fewer than three upcoming festival dates, they sit in a wide row (date, poster, city of that night). From three onwards they group **by month**. Each card shows the city of that next or latest night. Club nights stay on `/agenda`. The event page, the set page and the sitemap link/emit both levels; breadcrumbs read Festival › Edition › Event.
- Adding a multi-edition festival = one entry in `FESTIVAL_BRANDS` pointing at existing `FESTIVAL_SERIES` slugs. Use `seasons` only for seasons with no name of their own.

**Admin chat vs. festival editions (29 Sep 2026 incident).** Two capture posters broke Olibass: a 2025 Open Air poster **overwrote** the 19 Sep 2026 row (same slug, year ignored), and the Snow Edition Feb 2026 poster (no year) was pushed to **27 Feb 2027** as a new duplicate. Fixed in `findDuplicateEvent` / `upsertEventAction` (`src/lib/admin-chat.ts`): same slug with a different year = another edition (inserted as `<slug>-<year>`); if the year was guessed by `normalizeUpcomingEventDate`, an event of the same edition series (and season) on the same day/month is treated as the existing one and keeps its date. Data restored on the same row id (saves/favourites kept); 2025 moved to `olibass-music-festival-open-air-2025`; `/events/olibass-snow-edition` 301 → the 2026 row.

**Events (`EventsExplorer`, `/[lang]/events`):** **Compact** cards use a fluid grid `repeat(auto-fill, minmax(9.25rem, 1fr))` with date and title at **11px** (28 Sep 2026 — the old `3 / 5 / 7 / 10` columns put 9px type on ~100px cards at 768 and 1133). Poster `sizes`: `(max-width: 700px) 46vw, 200px`. Large and list views are unchanged. Detail: [Tablet layout](#tablet-layout-28-sep-2026). Footer acts as a **traffic light** by calendar day: **past** events (last day `date_end` or `date_start` before today, local midnight) use **`var(--red)`** with **white** text; **still upcoming** use the **brand yellow** **`var(--yellow)`** (same token as the logo / navbar) with **`var(--ink)`** text. **Hover** lightens the footer with `color-mix(…, white, 50%)` on both colours; the **strip behind the poster** uses a matching tint (**red mix** when past, solid yellow when upcoming) so image and footer read as one unit. The card `<Link>` is **`group/link`**, so **`group-hover/link:`** on the footer fires when hovering the image (and vice versa). **`CardThumbnail`** uses **`groupHoverGroup="link"`** for poster zoom. Rows use **`items-stretch`**, **`h-full`** on the link, and **`flex-1`** / **`min-h-*`** on the footer so **footer heights align** within each grid row (large and compact). **Calendar year view** (`view_calendar`): each day with events is **red** if every event touching that day is **past**, **yellow** if at least one is still **upcoming** (same `isEventPast` rule); legend copy in **`calendar_legend_past`** / **`calendar_legend_upcoming`**. **Clicking a day** opens a **portal modal** (poster, dates, location, lineup excerpt, description snippet, **CTA link** to the full event page — no direct navigation from the cell). Copy under **`calendar_modal_*`** keys in `en.json` / `es.json`. **Slices (28 Sep 2026):** large, compact and list paint **`EVENTS_PAGE = 40`** cards per year; the rest arrive via «Ver más». Calendar view receives the **whole year** (`paged` only when `view !== 'calendar'`). Changing the date or country filter resets the slice during render. Each heart reads the shared `useFavoriteToggle` store (one `favorite_events` query per user, not one per card).

**Events agenda article (17 Oct 2026).** The forward-looking pair of the fortnight: `node scripts/generar-blog-agente.mjs --agenda [YYYY-MM-DD first day]` (default: today in Madrid). It publishes the breakbeat nights of the next 14 days (`digest.kind = 'agenda'`, slug `agenda-breakbeat-<from>-<until>`, category `article`). The page renders them with **`AgendaDigest`** (design of 17 Oct 2026, approved on a mock-up). It has these sections:

- A mosaic of the posters of the nights with the most stars, and four stat tiles: nights, cities/provinces, Top 100 artists and names.
- **"The ones you can't miss"**: a podium of the three nights with the most Top 100 artists on the bill, with each artist's face and rank, plus bars for every other night with stars.
- **"Where the stars play"**: one portrait per artist, with rank, dates and "×2" when they play twice.
- **"The map by province"**: an SVG with the real province shapes, cropped to the ones with nights. Colour shows the number of nights, with a dot per city. Nights outside Spain (and the Canaries) go in a box. Each province links to its card (`:target`).
- **"The two weeks at a glance"**: a Monday-first calendar, with a red dot when a night has a star.
- **"The full agenda"**: Top 100 names highlighted in yellow with their rank, and FESTIVAL, VINYL and TOP 100 tags.
- A yellow CTA to `/events`.

The lines in each block are built from the numbers, not by the model. Stars are the `/topalltimes` artist board (`getCommunityArtistBoard`, same self-vote skips). The agenda uses the first **100** artists by saves, even though the `/topalltimes` page only shows 50 (17 Oct 2026). Having tracks in the Top 100 songs list doesn't count: only the artist rank. The generator reads that board with `community-monthly?artists=100` (default 50, max 150). Each bill line is split on `vs` / `b2b` / `&` / `feat`… before matching. Geometry lives in `data/geo/spain-provinces.json`: click_that_hood plus the Portugal outline, simplified and server-only (`src/lib/spain-map.ts`). `events.coords` is usually empty, so the generator geocodes each city with Nominatim and stores the result in `digest.places`. It does **not** write `events.coords`, because the event page uses that field for its Google Maps link. Without coordinates, the province comes from the city text. To refresh the places of a published article without touching copy or date: `--agenda <from> --forzar --mantener-textos`. **OpenGraph image and cover:** always the poster of the #1 highlighted night, the one with the most Top 100 artists (`agendaCoverImage`). Ties go to the best rank, then the longest bill. The OG image is computed live in `generateMetadata`. The generator stores that same poster in `image_url` for the blog list, never the first one by date. The list is loaded live (`loadAgendaNights`, 5-minute public cache), so a night added later shows up without regenerating the copy. Cancelled nights are left out; a night already running whose end falls inside the window stays in. **R / F (admin only)** on that article is the events reel (`animEvents`): intro, 5 seconds per poster at its real proportion, outro. Up to 24 nights; the ending counts the rest. No audio. Those buttons are not on `/events`.

**Events reel (17 Oct 2026, admins only).** The clip lives on the agenda article above, not on `/events`. It opens with “you're gonna miss them” / «te los vas a perder», then **5 seconds per event**. Posters come back uncropped from `/api/admin/share-reel-images` with `mode: 'poster'`.

**Event detail (`/[lang]/events/[slug]`):** Full-width **hero ticket CTA** when there is a ticket/website URL, the event is **not past** by date (`isEventPastByDate`: last calendar day of the event before today), and either **`event_type === 'upcoming'`** or **`tickets_url` / `website`** is a **MonsterTicket** host (`monsterticket.com`, `monsterticket.es`, including subdomains). **`preferredHeroTicketUrl`** prefers MonsterTicket over other URLs. Copy for MonsterTicket: **“Compra de entradas”** / **“Buy tickets”**; generic links keep **“Comprar entradas”** / **“Get tickets”**.

### Artist showcase (home & label roster) — `ArtistShowcase`

**`src/components/ArtistShowcase.tsx`** renders the big dark "fanzine" artist covers (flag, fans, genres, waveform, square red play) and is shared by two surfaces via the **`layout`** prop:

- **`stage`** (home): vertical stack on mobile, horizontal carousel from `lg` up with a **sticky index column** (numbered artist list that highlights the one on screen and shows a mini equalizer while it plays).
- **`rail`** (label detail `/[lang]/labels/[slug]`): horizontal carousel at **every** width. The roster comes from **`labels.key_artists`**, resolved against `artists` **by slug and by name** (parallel lookups); artists without a profile page render as non-linking cards.

**Label page order** (Aug 2026 redesign): header (logo, title, favorite, **Beatport Top 10** accordion, **“On Optimal Breaks”** accordion — the label’s New Releases + digital and YouTube archive via `ArtistFeaturedTracks` with `origin.kind: 'label'`, fed by `fetchLabelOnSitePicks` in `src/lib/artist-related-content.ts`; 40 Breaks are not listed — and the Discogs CTA) → **roster carousel** → bio + sidebar (key releases + links only).

**Playback:** the play button queues the artist’s **Beatport Top 10 previews** through the global `preview` mode (`usePreviewAudioGated` → persistent `MiniPreviewBar`), with per-track **save** (`mode: 'url'` + snapshot with artist origin) and **share** payloads, and `originPath` pointing back to the card for the mini-player’s back-to-origin tap. An `IntersectionObserver` pre-warms the audio engine when the section approaches the viewport so the first tap plays inside the user gesture (no “tap to listen” overlay).

**Mobile rail UX (do not regress):**

- The card is **`calc(100% − 32px)` wide with `max-w-full`**, and the whole ancestor chain carries **`min-w-0`** — a card must **never** be wider than the viewport (the original bug: percentage `min-w` resolved against an unconstrained flex container, the poster panned sideways and the play button scrolled out of reach).
- **`snap-start snap-always`**: each swipe advances exactly **one artist**; the ~20 px **peek** of the next cover (dimmed) is the swipe affordance. Desktop keeps the centered 92/90 % peek (`lg:snap-center`).
- **Arrows are desktop-only** (`hidden lg:grid`). On mobile the **sticky counter bar** (`01/06 NAME`) doubles as navigation: on rails it is a **button** that jumps to the next artist (wrapping to the first). Its `top` matches the **real header height** (`top-[52px] sm:top-[60px]`) so its border is never clipped.
- The hard `box-shadow` on `.obx-card` and the rail’s bottom padding exist **only ≥ 1024 px** (they added phantom width/height on mobile).
- Cover uses **`object-top`** on mobile (faces stay in the 400 px-tall crop); name and bio are `line-clamp-2`.
- Active-index tracking: on the mobile rail it compares **`offsetLeft` vs `scrollLeft`** (matches `snap-start`); desktop compares card centers.

---

## Performance & Core Web Vitals

Optimisations target **mobile Lighthouse** (LCP, CLS, unused JS) without changing product behaviour once the user presses Play.

### Catalogue thumbnails via `next/image` (`CardThumbnail`, Sep 2026)

Posters, portraits and logos are stored at original size (measured 28 Sep 2026: **114 event posters = 38.6 MB**, average 340 KB, two above 1 MB) and were painted with a raw `<img>` into 56–400 px cards, so `/events` downloaded ~39 MB. `src/components/CardThumbnail.tsx` (used by events, artists, labels, scenes, blog, home, favourites…) now renders **`next/image` with `fill` + `sizes`**: Vercel Image Optimization serves the width the card actually needs, in WebP, cached at the edge (`images.minimumCacheTTL: 2678400`, 31 days; event posters carry `?v=updated_at`, so replacements are not trapped by that cache). As of 31 Dec 2026 the 2048/3840 variants are not generated.

- **`sizes`** defaults to a catalogue card (`100vw / 50vw / 400px`). Pass a tighter value where the frame is smaller: `EventsExplorer` uses `LARGE_POSTER_SIZES`, `COMPACT_POSTER_SIZES` (10 columns → `10vw`), `LIST_POSTER_SIZES` (`56px`) and `CALENDAR_MODAL_POSTER_SIZES`. Wrong `sizes` = the old full-size download again.
- **`preload`** (Next 16 name; `priority` is deprecated) on the first cards of the first year group (5 in large, 10 in compact) for LCP; the rest stay `loading="lazy"`.
- Hosts outside `images.remotePatterns` (`next.config.js`) fall back to `unoptimized` automatically (`canOptimize`) instead of a 400 from the optimizer. If you add an image CDN, extend both the config and `OPTIMIZABLE_HOST`.
- Broken URLs (404 in Storage) still fall back to the branded placeholder (`onError`).
- `/events` page: header renders immediately, the list streams inside `<Suspense fallback={<LoadingBreaks/>}>` (same pattern as `/charts` and `/topalltimes`).

Do not go back to `<img>` in `CardThumbnail`, and do not set `unoptimized` globally.

### Lazy global audio (`LazyDeckAudioProvider`)

**`DeckAudioProvider`** (~1900 lines, preview queue, mini-bars, Web Audio deck) is **not** in the initial JS bundle on most routes. **`LazyDeckAudioProvider`** wraps the app in `src/app/[lang]/layout.tsx` and dynamically `import()`s the real provider when:

1. The user triggers playback (**deck**, **mix**, or **preview**) — via **`useAudioEngineGate().requestLoad(action)`** and **`PendingActionRunner`** (runs the pending action once the provider mounts), or
2. **`sessionStorage`** key **`ob_audio_active`** is set (audio was active; reloads the engine after navigation or refresh).

Until then, consumers use **gated hooks** that enqueue the first action without throwing:

| Hook | Used by |
|------|---------|
| **`usePreviewAudioGated`** (`src/hooks/useGatedDeckAudio.ts`) | `ChartView`, `BeatportTopTracks`, `TracksSection`, `CommunityMonthlyTop` |
| **`useMixAudioGated`** | `MixesExplorer`, `DashboardMixPlayButton` in `user/shared.tsx` |
| **`useDjDeckControl`** (inline in `DjDeck.tsx`) | Home DJ deck UI (static placeholder until first Play) |

**`useOptionalDeckAudio`** / **`useDeckAudioMaybe`** return safe defaults when the engine is not mounted (`BackToTop`, etc.).

**Stable shell on first Play.** `LazyDeckAudioProvider` always renders the same wrapper around `{children}` (`<DeckAudioContext.Provider>` + the padding `<div>`) so the React tree of pages like `ChartView` is **not** remounted when the engine finally loads. The engine is mounted as a sibling in `engineOnly` mode and binds its context value, padding class and overlays via **`onBind(shell)`**; the lazy provider stores them in state and re-publishes. Without this, the accordion state in **`/charts`** (`openPicks` / `openForty`) collapsed on the very first play because the subtree was being replaced.

**Player overlay portaled to `<body>`.** The mini-player and `PreviewAutoplayOverlay` are mounted via **`createPortal`** into a stable `<div id="ob-audio-overlays">` appended to `document.body`. This guarantees `position: fixed` on the bar always resolves against the viewport and is unaffected by any wrapping element introduced by the lazy gate, route transitions, or PWA standalone quirks.

**Visual viewport sync (iOS PWA).** Both **`MiniPlayerShell`** (the bottom bar) and **`BackToTop`** read **`useViewportBottomOffset`** (`src/hooks/useViewportBottomOffset.ts`), which subscribes to `visualViewport.resize` / `scroll`, plus `pageshow`, `focus`, `orientationchange` and `visibilitychange`, and adds `window.innerHeight − (visualViewport.height + visualViewport.offsetTop)` to the element's `bottom`. After every "wake" event it re-measures at ≈80/250/600/1200 ms because iOS standalone needs a few frames to report the real viewport values once the app comes back to the foreground (e.g. **after Web Share to Facebook / WhatsApp**, switching apps, or lock/unlock). Two extra safeguards handle the share-sheet case: measurements taken while `document.hidden` or with a drift **> 40% of the viewport height** are discarded (that only happens while a native overlay — share sheet, keyboard — is transiently shrinking the visual viewport; the real post-lock drift is tens of px), and while the applied offset is **> 0** the hook keeps re-measuring on a short interval (**self-healing**) until it returns to 0 — iOS sometimes fires *no* event at all when the share sheet closes, which used to leave the bar frozen mid-screen. Without all this, the layout viewport drifts from the visual viewport and `bottom: 0` ends up "floating" mid-screen; the compensation keeps the player and the back-to-top button anchored to the visible bottom edge.

### Fonts & render-blocking CSS

- **Layout imports:** `@fontsource/unbounded/latin-700.css`, `@fontsource/unbounded/latin-900.css` only (latin subsets, not full multi-script CSS).
- **Preload:** `<link rel="preload">` for **`unbounded-latin-900-normal.woff2`** (home hero H1 — typical LCP element).
- **`DeferredFonts`:** loads Special Elite (body/prose), Courier Prime, Darker Grotesque, Unbounded 400 after hydration (Special Elite immediately; others on idle). **`body`** uses monospace fallbacks until Special Elite arrives.
- **`next.config.js`:** webpack rule `type: 'asset/resource'` for `.woff2` imports used in the preload path.

### Other layout / route optimisations

- **`DjDeck`:** `next/dynamic` on the home page with a fixed-height placeholder (deck JS not in home first chunk until visible chunk loads). **Tracks** (URL `/charts`, same label as the menu) and **Top 100** are the two doors: first in the desktop nav (Tracks yellow, Top 100 orange; red is only the page you are on). In the mobile menu they are two large hard-shadow buttons on a black block; the other sections sit in a grid. On mobile the header is `fixed` (desktop stays `sticky`), so opening the menu mid-page drops it under the bar, not at the top of the document. Also a strip under the header on other public pages (not on the home, not on those two routes, not in admin), two home banners, the red closer, and a black band in the footer. Do not remove them. **While the Parkineo contest lasts** (`PARKINEO_CONTEST_PROMO`), the menu adds **Contest** to the right of All-time, in red, and that strip asks for a vote and leads to `/parkineo/concurso` (also on the home). The three doors stay.
- **`ChartsPromoModal`:** opens only after **2nd page view** in the session or **40 s** on site — not on first paint. Guests can see it again after **24 h**; logged-in accounts after **3.5 days**. Never on `/charts`. The poster asks people to hit **+** (those saves build the community track and artist charts).
- **`BackToTop`**, **`GoogleAnalytics`**, **`ServiceWorkerRegistration`:** dynamic client imports in `[lang]/layout.tsx`.
- **`/[lang]/history`:** `export const revalidate = 300` (ISR) where applicable.
- **Removed** `export const dynamic = 'force-dynamic'` from `[lang]/layout.tsx` so static/ISR pages can cache HTML when data allows.

### Supabase Data Cache for public reads (Disk IO protection)

**Incident (Aug 2026):** the Supabase instance exhausted its **Disk IO Budget** — every public page view (bots included) ran the full catalog queries with no cache, and the middleware called Supabase Auth on every request with no timeout. When the DB throttled to its 5 MB/s baseline, the middleware exceeded Vercel's 25 s limit and the whole site returned **504 `MIDDLEWARE_INVOCATION_TIMEOUT`**. Compute was upgraded **Nano → Micro**, and the app now caches all public reads:

- **`createCachedSupabase()`** (`src/lib/supabase-server.ts`): cookie-less read client whose PostgREST GETs are stored in the **Next/Vercel Data Cache** with **`revalidate: 300`** (5 min). Used by every public catalog page — home, `/charts`, `/artists` (+ detail), `/labels` (+ detail), `/events` (+ detail + OG image), `/mixes`, `/scenes` (+ detail), `/blog` (+ detail), `/history`, `/organizations/[slug]` — plus `sitemap.ts`, `/api/search` and `/api/og/story`. DB publishes show on the public site within **≤ ~5 min**; the admin panel reads live data and is unaffected.
- **Do not** switch these pages back to `createServerSupabase()` (calling `cookies()` disables all caching → every visit hits the DB again) and do not use the cached client for per-user data or writes.
- **Middleware** (`src/middleware.ts`): `supabase.auth.getUser()` runs **only** when the request carries Supabase auth cookies (anonymous traffic skips Auth entirely), the Auth fetch is aborted after **2.5 s** (`AbortSignal.timeout`) and wrapped in try/catch — a Supabase outage can no longer take the whole site down with 504s.
- `/charts` and `/blog` declare `export const dynamic = 'force-dynamic'` because they depend on `searchParams` (`?week=`, `?play=`, `?page=`); their fetches still go through the Data Cache.
- **Paged reads (`src/lib/supabase-paginate.ts`, 28 Sep 2026).** PostgREST silently caps a query at **1,000 rows**, and the Next Data Cache **drops entries over 2 MB**. `fetchAllPages` (artists, events, mixes, artist/label slug maps on `/charts`) and `fetchAllPagesByCursor` (the `/charts` outline) read **500-row pages** with a stable `ORDER BY`, so nothing is truncated and every page stays cacheable. Do not replace these with a single unbounded `select`.
- **Cursor pages for whole-table reads (11 Nov 2026).** With `.range()`, page N makes Postgres walk and discard N × 500 rows. The `/charts` outline read `chart_featured_tracks` (~22,500 rows) as **45 OFFSET pages fired in parallel**, so every load walked the table about 22 times: 256,000 calls since August, 379 ms average, ~27 h of CPU on a 2-core Micro. **`fetchAllPagesByCursor`** asks for «the next 500 after the last `id`», in series: each page costs the same (≈1–2 ms measured). The same day, the Top 100 and artist-board saves (`community-monthly`, `community-top-artists.ts`) and the fortnight's earlier tracks (`fortnight-live.ts`) moved to cursor pages too. Saves arrive in `id` order and are re-sorted by `created_at` with **`sortByCreatedAt`**: a name tie goes to the first save, so the Top keeps every position (verified in production: 7,141 saves, 0 differences across 100 tracks and 150 artists). **In plain terms:** the same rows are read, with the same 5-minute cache; only the work Postgres does to return them changes. **Rule for new code:** reading a whole table of more than a few pages = cursor; `.range()` only for lists with a visible «next page».
- **Incident 11 Nov 2026 (Disk IO Budget again, API hung).** Around 14:12 Supabase emailed that the project was depleting its Disk IO Budget. PostgREST was left with 3 sessions `idle in transaction` and stopped answering: every REST read timed out, Auth and direct Postgres still worked. Visible effects: the **admin menu disappeared** (the header reads `profiles.role` through the API; the role itself was intact), and the Vercel build of `5170a69` failed because home, `/mixes`, `/agenda` and `/artists` took over 60 s to prerender. Killing the stuck sessions and `NOTIFY pgrst` were not enough; **Restart project** (Settings → General) brought it back. Then `c3d3cbef` switched the outline to cursor pages. Diagnosis recipe (direct Postgres via `DATABASE_URL`, not REST): `pg_stat_activity` for `idle in transaction` sessions of `authenticator`; `pg_stat_statements` ordered by `total_exec_time` and `wal_bytes`; `pg_stat_database.temp_bytes` (268 GB lifetime, never reset). The DB fits in RAM (cache hit 100 %), so the IO comes from CPU-bound scans, temp files and writes (`track_play_events`, `player_diagnostics`), not table reads. Next steps, in order, if the warning returns: a `pg_trgm` index for `/api/search` (second most expensive: ~70k `ilike '%…%'` calls), then Micro → Small (≈ $5/month more on Pro; confirm in *Settings → Compute*).
- **Growth indexes (migration `082_growth_indexes.sql`, applied).** `release_year` / `release_date` on featured tracks, `year` on vinyl, published editions by week, `events.date_start`, `mixes (year, created_at)`, `saved_chart_tracks (user_id, created_at)`. Without them the archive-by-year query and the date-sorted listings seq-scan a table that only grows.

Guard rule for agents: `.cursor/rules/supabase-cache-lecturas-publicas.mdc`.

### Home SEO (breakbeat)

- Home metadata and JSON-LD lead with **breakbeat**; visible H1 includes **`sr-only`** “Breakbeat —” plus **OPTIMAL BREAKS** styling; section H2s in dictionaries include **breakbeat** in the highlighted span. See commits on `main` (May 2026).

---

All OG images are declared **1200 × 630 PNG** (Meta's recommended size, `1.91:1`). Sources:

| Route | Component | Notes |
|-------|-----------|-------|
| `/:lang/opengraph-image` | `DefaultOgImage` (`src/lib/DefaultOgImage.tsx`) | Branded fanzine card for the home + fallback for every page that doesn't override. Satori JSX — every container with multiple children sets `display: flex` (required by Satori; missing it causes a 500 on the route). |
| `/:lang/events/[slug]` (`generateMetadata`) | `events.og_image_url` or `image_url` | Same as artist pages: Facebook/WhatsApp fetch the JPEG from Storage. No per-event `opengraph-image.tsx` (that route was serving the «OB» fallback). Olibass uses a 1200×630 contain of the full flyer (logo + date, no crop). |
| `/:lang/charts` (static) | `public/images/opengraph/sections/charts-catalog.png` (`-en` on `/en`) | Catalog card: “more than 22,000” breakbeat tracks (public floor 15 Oct 2026: more than 22,000). Floor bumps at 23,000. Copy: `seo.charts`. Shared-track `?play=` still uses the track artwork. |
| `/:lang/mixes` (static) | `public/images/opengraph/sections/mixes-screenshot.png` | Section screenshot. Copy key `seo.mixes`. |
| `/:lang/<charts\|artists\|labels>?play=…` | `generateMetadata` overrides (see **Per-track sharing**) | Rewrites `og:title` / `og:description` / `og:image` to the shared track (Beatport `artwork_url`) when the query carries `?play=<source>:<id>`. |

**Event poster freshness (versioned OG URL).** The poster lives at a **fixed** Storage path (`media/events/<slug>/poster.*`, overwritten with `upsert`), so its URL never changes when the flyer is replaced — and Facebook/WhatsApp cache the scraped card **per URL**. Since migration `065_events_updated_at.sql`, `events.updated_at` (trigger `events_updated_at`) acts as the cache version: `generateImageMetadata` in `opengraph-image.tsx` puts its epoch **in the emitted image path** (`…/opengraph-image/<epoch>?<hash>`), so every row update produces a brand-new og:image URL. (An explicit `openGraph.images` in `generateMetadata` does **not** work here: the same-segment file convention always overrides it — verified on Next 14.2.) Inside the OG route the poster is fetched with `?v=<epoch>` too, busting the Vercel Data Cache and the Supabase CDN — the old `cache: 'force-cache'` without version pinned the poster bytes forever. `/events` and the detail page version the visible `image_url` the same way (`imageCacheVersion` / `versionedImageUrl` in `src/lib/image-url.ts`). Everything refreshes within ≤ ~5 min (Data Cache) of a row update; for links **already scraped by Facebook**, force one refresh via the [Sharing Debugger](https://developers.facebook.com/tools/debug/).

**Event `description` meta tag.** `generateMetadata` in `src/app/[lang]/events/[slug]/page.tsx` composes the description as `"FECHA · VENUE, CIUDAD, PAÍS — descripción"`:

- `metaDateLabel(date_start, date_end, lang)` → short range: `"5 sept 2026"` or `"5–7 sept 2026"` (same locale as the UI).
- `metaPlaceLabel(venue, city, country)` → deduped by lowercase (avoids `"Granada, Granada, Spain"` when `venue` already contains the city).
- Long description is the localised `description_es` / `description_en`.
- `detailPageMetadata` applies **`smartTruncate(160)`** so the head (date + place) is preserved and only the long description is clipped, never mid-word.

### Vercel Firewall: bypass for OG scrapers

Even with `robots.txt` allowing `facebookexternalhit`, Meta's Sharing Debugger will still show **403** if Vercel's **DDoS Mitigation** (always active) or **Bot Protection** (optional) treats the scraper IPs as automated traffic. **Fix is not in code** — it's a one-time allowlist in the Vercel dashboard:

1. Project → **Settings → Firewall** → **Add New… → System Bypass** (`0 / 25`).
2. Condition group `Matches any`, all rows = `Request Header` · `User-Agent` · `Contains`, one row per UA: `facebookexternalhit`, `Facebot`, `meta-externalagent`, `WhatsApp`, `Twitterbot`, `LinkedInBot`, `Slackbot-LinkExpanding`, `TelegramBot`, `Discordbot`. (Or a single `Matches Regex` row if your plan exposes it.)
3. Save. *System Bypass* is the correct action: it skips **managed rulesets** (DDoS + Bot Protection) without disabling them for anyone else. Custom `Rule` → `Bypass` also works but isn't as explicit about skipping the system layer. `Rule` → `Log` / `Allow` / `Challenge` do **not** fix a 403 from DDoS Mitigation.
4. After saving, re-run [Meta Sharing Debugger](https://developers.facebook.com/tools/debug/) and use [Batch Invalidator](https://developers.facebook.com/tools/debug/sharing/batch/) on the URLs you want re-scraped.

The same allowlist is mirrored at `robots.txt` level in `src/app/robots.ts` (`OG_CRAWLER_USER_AGENTS`), so both layers stay in sync.

---

## Supabase Storage (`media` bucket)

SQL migration: `supabase/migrations/005_storage_media.sql`

- Creates a **public** bucket named **`media`** (image MIME types, ~5 MB per file by default).
- **Public read** policy so URLs work in `<img>` and with the site CSP (`img-src` includes `https:`).
- Writes from the browser are **not** opened to anonymous users by default; uploads are intended via **Dashboard**, **service role**, or a future admin API.

Server-side helpers:

- `src/lib/supabase-admin.ts` — `createServiceSupabase()` (requires `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY`, **server only**).
- `src/lib/supabase-storage.ts` — `publicMediaObjectUrl()`, `uploadPublicMedia()` for scripts or Route Handlers.

After uploading a file, store the **public object URL** in the corresponding `image_url` column (or build it with `publicMediaObjectUrl('path/inside/bucket.jpg')`). Prefer **`.webp`** for new objects when you control the file; the URL in the database must match the uploaded extension (see [IMAGES_AND_WEBP.md](docs/IMAGES_AND_WEBP.md)).

**CLI upload (local file → bucket `media`):** with service/secret key in `.env.local`:

```bash
npm run media:upload -- ./my-cover.webp events/raveart-summer-festival-2025/cover.webp
```

Script: [`scripts/upload-storage-media.mjs`](scripts/upload-storage-media.mjs). It prints the public URL and a sample `UPDATE` for `events.image_url` (or any table with `image_url`). Only upload images you have the **rights** to use (own photos, licensed assets, or explicit permission from rights holders).

---

## Authentication (Supabase Auth, Google OAuth and email templates)

**App routes:**

- `src/app/[lang]/login/` — email/password sign up & sign in, **Google OAuth** (“Continue with Google” on login & sign up), and forgot password (sends recovery email). Reads `?next=` (safe internal redirect) and `?auth_error=` (`cancelled`, `exchange`, `timeout`, `oauth`) to show bilingual error messages. In sign-up mode, ticking **“I'm a break artist”** before clicking Google also stores `ob_artist_intent` in `localStorage`.
- `src/app/[lang]/reset-password/` — **new password form** after a valid recovery session (this is the screen users expect after clicking the email link).
- `src/app/[lang]/auth/confirm/route.ts` — **server** [`verifyOtp`](https://supabase.com/docs/reference/javascript/auth-verifyotp) with `token_hash` + `type` from the link query string; sets the session cookie and redirects. **`type=recovery`** → `/{lang}/reset-password`; other types (e.g. signup) → `/{lang}/login` (or a safe `?next=` path only).
- `src/app/[lang]/auth/callback/` — **client page** for **OAuth (Google) PKCE**: handles `?error=access_denied` / OAuth errors immediately (redirects to `/{lang}/login?auth_error=cancelled|oauth` without waiting for timeout); checks `getSession()` before and after `exchangeCodeForSession(code)` and handles `INITIAL_SESSION` so the automatic exchange from `@supabase/ssr` (`detectSessionInUrl`) never races into a false `auth_error=exchange`. If Supabase lands here **without** `code` but with email params (e.g. `token_hash` nested inside `?next=`), the client **redirects to** `/{lang}/auth/confirm` so the server can finish verification (avoids hanging on “Confirming session…”).
- Legacy: `src/app/api/auth/callback/route.ts` — redirects to `/{locale}/auth/callback` preserving `code` / `next` for old `redirect_to` values.

Helpers: `src/lib/auth-callback.ts` (`normalizeRelativeNext`, `isSafeAppPath`, `parseOtpFromAuthCallbackParams`, etc.). Middleware skips session refresh on paths containing `/auth/callback` and `/auth/confirm` so auth cookies are not disturbed mid-flow.

**Google OAuth (live since 19 Dec 2026, commit `b76a3a63`; own-domain callback 22 Dec 2026):**

- **Own-domain OAuth flow (`src/app/api/auth/google/route.ts`, 0 €/mo):** instead of routing through Supabase's `/auth/v1/callback` (which made Google's consent screen display `wfekymvossnjdncbvtua.supabase.co`), `signInWithGoogle(nextPath?)` sends the user to **`/api/auth/google`**. The same route handles both start (sets an `HttpOnly` state/nonce cookie and redirects to Google with `redirect_uri=https://www.optimalbreaks.com/api/auth/google`) and callback (validates `state` in constant time, exchanges `code` at `oauth2.googleapis.com/token`, and calls `supabase.auth.signInWithIdToken({ provider: 'google', token: id_token, access_token, nonce })` writing the `@supabase/ssr` session cookies directly onto the redirect response). Google's consent screen therefore displays **`www.optimalbreaks.com`** with no Supabase Custom Domain add-on.
- **Google Cloud Console:** account `contacto@optimalbreaks.com`, project **`Optimal Breaks`** (`optimal-breaks`, number `329041278760`).
  - **Branding:** app name `Optimal Breaks`, support/developer email `contacto@optimalbreaks.com`, homepage `https://www.optimalbreaks.com`, privacy `/es/privacy`, terms `/es/terms`, authorized domains `optimalbreaks.com` (and legacy `wfekymvossnjdncbvtua.supabase.co`). **No logo** uploaded so basic scopes (`openid` / `email` / `profile`) stay live without waiting for brand review.
  - **Audience:** External, status **In production** (any Google account can sign in).
  - **OAuth 2.0 Web Client:** `Optimal Breaks Web (Supabase)` (client ID `329041278760-d8e3uog9nisf8k3n5fg96kjfersmk2l6.apps.googleusercontent.com`; client secrets stored **only** in Vercel env vars `GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_SECRET` and Supabase Auth, never in Git).
    - Authorized JS origins: `https://www.optimalbreaks.com`, `https://optimalbreaks.com`, `http://localhost:3000`.
    - Authorized redirect URIs: `https://www.optimalbreaks.com/api/auth/google`, `http://localhost:3000/api/auth/google` (plus legacy `https://wfekymvossnjdncbvtua.supabase.co/auth/v1/callback`).
- **Supabase Auth (`wfekymvossnjdncbvtua`):** Google provider enabled under **Authentication → Sign In / Providers → Google** (validates `id_token` audience and SHA-256 `nonce` in `signInWithIdToken`). Allowed Redirect URLs: `https://www.optimalbreaks.com/**`, `https://optimalbreaks.com/**`, `http://localhost:3000/**`.
- **Database & avatars (no migration required):** `on_auth_user_created` (`public.handle_new_user()`) already maps Google metadata (`full_name` / `name` → `profiles.display_name`, `avatar_url` / `picture` → `profiles.avatar_url`) with safe defaults (`role = 'user'`, `is_tracks_public = true`). Existing email/password accounts using the same Google address link automatically in Supabase Auth preserving `id`, saves, favorites, role and artist claims. `ProfileSection` renders `profile.avatar_url` (`referrerPolicy="no-referrer"`, fallback to initial), `lh3.googleusercontent.com` is allowed in `next.config.js`, and `/[lang]/privacy` §9 discloses Google sign-in data.

**Redirects from the app (must match [URL Configuration](https://supabase.com/dashboard/project/_/auth/url-configuration) allow list):**

- **Google OAuth** — `signInWithGoogle(nextPath?)` (`AuthProvider.tsx`) → `/api/auth/google?lang=…&next=…` (server handles Google OAuth + `signInWithIdToken` and redirects to `next`, default `/{lang}/dashboard`).
- **Sign up** — `emailRedirectTo` → `https://…/{lang}/auth/confirm` (email link should hit this route with `token_hash` + `type`; see templates below).
- **Password reset** — `redirectTo` → `https://…/{lang}/auth/confirm` (same; after `verifyOtp`, user is sent to `/{lang}/reset-password`).

**HTML email templates (branded, Outlook-friendly tables):** copy from [`mailing/supabase/`](mailing/supabase/) into **Supabase Dashboard → Authentication → Email**. The repo templates use **`{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=…`** for the main button/link so the first hop is **your** `/auth/confirm` endpoint (recommended for SSR; avoids broken PKCE-only redirects). Full file list, `type` per template, paste steps, variables, and SMTP notes: [`mailing/supabase/README.md`](mailing/supabase/README.md).

Use **custom SMTP** (e.g. OVH) under Auth settings if you want `From:` on your domain; disable link-tracking that rewrites URLs.

**Product / campaign emails (not Auth):** OVH SMTP from `.env.local` + [`scripts/enviar-campana-mail.mjs`](scripts/enviar-campana-mail.mjs) (`npm run mail:campaign -- --test` then `--send`). Outlook-first tables, bilingual ES/EN, Beatport art converted to **inline JPEG (CID)**. Spec and first send (My Tracks / Top 100, 26 Aug 2026): [`docs/GUIA_MAILS.md`](docs/GUIA_MAILS.md).

---

## Project Structure

Layout below is relative to the **repo root** (the directory that contains `package.json`; local folder name may differ, e.g. `web optimalbreaks`).

```
<repo-root>/
├── docs/
│   ├── README.md               # Doc index + maintenance audit (what each .md covers)
│   ├── AI_PROMPTS_AND_AGENTS.md # Index: all .txt prompts, env defaults, APIs (ES/EN)
│   ├── ADMIN_CHAT_CAPTURA.md   # Admin chat widget (tools + Confirm, dates w/o year, PWA, OCR)
│   ├── ARTIST_AI_AGENT.md      # Full guide: AI artist agent (ES/EN)
│   ├── IMAGES_AND_WEBP.md      # public/images vs Storage, displayImageUrl, WebP rules
│   ├── USER_ENGAGEMENT.md      # Engagement = listens, listen time, «+»; hearts barely count
│   └── GUIA_MAILS.md           # Campaign + Auth mail (OVH SMTP, design, CID JPEGs)
├── mailing/
│   ├── supabase/               # Auth email HTML → paste into Supabase Email templates (see README there)
│   ├── save-tracks-top100.html # Last generated campaign HTML (script output)
│   └── firma-*.html            # Email signature variants (not used by Supabase Auth)
├── data/
│   └── artists/                # One JSON file per artist → npm run db:artist
├── scripts/
│   ├── seed-supabase.mjs            # Run SQL migrations / seed (needs Postgres URI)
│   ├── actualizar-artista.mjs       # Upsert artists from JSON (Supabase REST API only)
│   ├── ensure-artist-json-in-db.mjs # Compare JSON vs DB; upsert if bios differ
│   ├── generar-artista-agente.mjs   # OpenAI → data/artists/<slug>.json
│   ├── elegir-foto-artista.mjs      # npm run db:artist:photo — SerpAPI + OpenAI → Storage + UPSERT
│   ├── sync-artist-public-portrait-urls.mjs  # db:artist:sync-public-portraits — map + public/images/artists → image_url
│   ├── upload-storage-media.mjs     # npm run media:upload — local file → bucket `media`
│   ├── chart-40-breaks.mjs           # npm run db:chart — weekly 40 Breaks
│   ├── chart-featured-upsert.mjs     # npm run db:chart:featured — New Releases (JSON → Supabase)
│   ├── chart-vinyl-upsert.mjs        # npm run db:chart:vinyl — Retro Vinyl Picks
│   ├── beatport-top-tracks.mjs      # npm run db:beatport:top — Top 10 on artist/label pages
│   ├── guia-base-datos.mjs          # npm run db:guia — scripted DB task index (`run chart-featured-file`, …)
│   ├── sync-timeline-artists.mjs    # db:timeline / db:timeline:sql
│   ├── sync-user-list-artists.mjs   # db:user-list — starter rows for extended name list
│   └── prompts/                # System prompts: artist, label, event enrich, admin chat, revision modes
│       ├── artista-agente-system.txt
│       ├── artista-agente-revision-system.txt
│       ├── sello-agente-system.txt
│       ├── sello-agente-revision-system.txt
│       └── evento-enriquecer-system.txt
├── public/
│   └── music/                  # MP3 tracks for the DJ deck
├── supabase/
│   └── migrations/             # SQL migrations (schema, users, storage, …)
├── src/
│   ├── app/
│   │   ├── globals.css         # Global styles, animations, grain overlay
│   │   ├── layout.tsx          # Root layout with metadata
│   │   └── [lang]/
│   │       ├── layout.tsx      # Lang layout: Header, LazyDeckAudioProvider, deferred fonts, dynamic GA/cookies
│   │       ├── page.tsx        # HOME — hero, deck (dynamic), marquee, timeline, artists, events, CTA
│   │       ├── history/        # Full breakbeat history by era
│   │       ├── artists/        # Artist directory (+ Supabase / fallback)
│   │       │   ├── layout.tsx  # Data reads cached 300 s (createCachedSupabase); no-store headers only for HTML/CDN
│   │       │   └── [slug]/     # Individual artist pages (related-artist name → slug links)
│   │       ├── labels/         # Record label directory
│   │       │   └── [slug]/     # Individual label pages (+ link to org when organization_id set)
│   │       ├── organizations/  # Promoter / umbrella org detail (e.g. Raveart)
│   │       │   └── [slug]/     # Related labels + promoted events
│   │       ├── events/         # Event calendar + iconic past events
│   │       │   └── [slug]/     # Individual event pages
│   │       ├── scenes/         # Breakbeat by region/country
│   │       │   └── [slug]/     # Individual scene pages
│   │       ├── blog/           # Articles, rankings, retrospectives
│   │       │   └── [slug]/     # Individual blog posts
│   │       ├── mixes/          # Essential mixes, classic sets, radio shows
│   │       ├── dashboard/      # Logged-in user area (favorites, sightings, …)
│   │       ├── login/          # Email/password + Google OAuth auth, forgot password
│   │       ├── auth/confirm/   # GET route: verifyOtp(token_hash, type) → session + redirect
│   │       ├── auth/callback/  # Client: OAuth PKCE (?code=); repair → /auth/confirm if needed
│   │       ├── reset-password/ # New password after recovery (session from /auth/confirm)
│   │       ├── privacy/        # Legal
│   │       ├── terms/
│   │       ├── cookies/
│   │       └── about/          # About, contact, collaborate
│   ├── components/
│   │   ├── Header.tsx          # Sticky nav, language switch, mobile menu, auth
│   │   ├── Footer.tsx          # Site map, legal, social, funding note
│   │   ├── ViewToggle.tsx      # Large / compact / list control (shared)
│   │   ├── ArtistsExplorer.tsx # Artists: search, filters, three views
│   │   ├── LabelsExplorer.tsx  # Labels: three views
│   │   ├── EventsExplorer.tsx  # Events: three views
│   │   ├── ScenesExplorer.tsx  # Scenes: three views
│   │   ├── MixesExplorer.tsx   # Mixes: three views, filters, lazy YT/SC embeds
│   │   ├── CardThumbnail.tsx   # Shared image / placeholder for cards & heroes
│   │   ├── DjDeck.tsx          # Interactive DJ controller (uses gated deck API until engine loads)
│   │   ├── LazyDeckAudioProvider.tsx  # Dynamic import gate for DeckAudioProvider
│   │   ├── PendingActionRunner.tsx    # Runs first play action after engine mounts
│   │   ├── DeferredFonts.tsx   # Non-critical @fontsource CSS after hydration
│   │   ├── ChartsPromoModal.tsx # Charts promo; deferred until engagement
│   │   ├── Marquee.tsx         # Tape strip with infinite scroll
│   │   ├── Timeline.tsx        # Dark section timeline
│   │   ├── ArtistCard.tsx      # Home / grid artist card (with thumbnail)
│   │   ├── EventFlyer.tsx      # Event flyer with tape decoration + thumbnail
│   │   ├── AuthProvider.tsx    # Supabase auth context
│   │   ├── GoogleAnalytics.tsx # GA4 via @next/third-parties + Consent Mode v2
│   │   ├── CookieBanner.tsx    # Cookie UI + consent events for GA (LCP-deferred bottom bar)
│   │   └── ShareButtons.tsx    # Social share on detail pages
│   ├── hooks/
│   │   ├── useGatedDeckAudio.ts # usePreviewAudioGated / useMixAudioGated
│   │   └── useUserData.ts      # Favorites, sightings, saved mixes, etc.
│   ├── dictionaries/
│   │   ├── en.json             # English translations
│   │   └── es.json             # Spanish translations
│   ├── lib/
│   │   ├── dictionaries.ts     # Dictionary loader
│   │   ├── i18n-config.ts      # i18n configuration (es, en)
│   │   ├── supabase.ts         # Browser Supabase client
│   │   ├── supabase-server.ts  # Server client (cookies)
│   │   ├── supabase-admin.ts   # Service role (server only)
│   │   ├── supabase-storage.ts # Storage URL + upload helpers
│   │   ├── artist-entity-match.ts  # Resolve related-artist names → slugs for internal links
│   │   ├── auth-callback.ts    # Safe redirect paths; parse token_hash from broken callback URLs
│   │   ├── seo.ts              # Metadata helpers
│   │   ├── audio-engine-pending.ts  # Pending play actions + sessionStorage key for lazy audio
│   │   └── security.ts         # Slug / locale sanitization
│   ├── types/
│   │   └── database.ts         # Full DB types: artists, labels, events, blog, scenes, mixes, history, profiles, …
│   └── middleware.ts           # i18n + Supabase cookie refresh (skips /auth/callback, /auth/confirm)
├── music/                      # Source MP3 files (copy to public/music)
├── propuesta12-fanzine-club.html  # Design reference
├── Historia del break.txt      # Research content
├── package.json
├── tailwind.config.js
├── tsconfig.json
├── next.config.js
└── postcss.config.js
```

---

## Design Aesthetic

**Fanzine Club Edition** — inspired by xerox zines, rave flyers and record shop culture:

- Paper texture background with grain overlay
- Yellow highlighter marks on headings
- Warning stripe danger bars
- Adhesive tape decorations
- Ransom-note style cards
- Cut-out label system (genre tags)
- DJ deck with spinning vinyl, tonearms, VU meters and knobs
- Red/yellow/acid/UV accent palette on cream paper

---

## Home — history timeline (`section_history`)

The dark **Timeline** on the home page (`src/components/Timeline.tsx`) is driven by **`home.section_history.items`** in `src/dictionaries/en.json` and `es.json`. Each row has a display **`year`** string (often a range), **`title`**, and **`desc`**.

**Order is not computed in code** — there is no sort by start year, end year, or midpoint. The JSON array order is **manual and editorial**: a narrative thread (origins → UK → …), **side paths** (e.g. US as a parallel map), and a **closing** block (e.g. global digital era last, as a layer that spans decades alongside other chapters). Overlapping periods are expected; placement follows **story flow**, not a single numeric rule. To reorder, edit `items` in **both** locale files.

**Events strip:** the home grid shows up to **four** rows where **`date_start` ≥ today** (local calendar `YYYY-MM-DD`), **`ORDER BY date_start ASC`**. If that query returns nothing, the page uses the **four latest** events by **`date_start` DESC**; if the table is empty, **`FALLBACK_HOME_EVENTS`** placeholders apply (`src/app/[lang]/page.tsx`).

---

## DJ Deck Features

The hero section includes a fully interactive DJ controller:

- **Audio playback** — plays real MP3 tracks from `/public/music/`
- **Scratch** — drag either platter up/down to scrub through the audio; vinyl rotates with your finger/mouse
- **6 tracks** — switch between them with ◄ ► buttons
- **Crossfader** — adjusts volume balance
- **Play/Pause** — main button + individual deck toggles
- **Progress bar** — clickable to seek
- **VU meters** — animate based on playback state
- **Tonearms** — move when playing/stopped
- **Touch support** — works on mobile
- **Two platters until `lg` (28 Sep 2026)** — portrait tablets keep the two-platter layout plus the horizontal mixer. The three-column grid (`1fr / 200px / 1fr`) starts at **1024px**. At 768 that grid squeezed each platter to ~205px. Do not switch it back to `md`. See [Tablet layout](#tablet-layout-28-sep-2026).
- **Auto-advance** — next track plays when current one ends
- **Locale switch (ES/EN)** — navigating between `/en` and `/es` **remounts** the `[lang]` layout (including **`LazyDeckAudioProvider`**). Any in-memory playback state is dropped; if `sessionStorage` still marks an active session, the engine may **reload** on the new locale without restoring the previous queue automatically.

---

## Layout, header, and mobile width

- **`html` / `body`** in `src/app/globals.css` use **`max-width: 100%`** and **`overflow-x: hidden`** (or `clip` where supported) to avoid horizontal “ghost” scroll on narrow viewports (`100vw` vs usable width). That clip also **hides real overflow**: a missing scrollbar does not mean the content fits. Measure each element’s right edge against `documentElement.clientWidth`.
- The **`<header>`** intentionally does **not** set `overflow-x: hidden`, so **absolutely positioned** panels (mobile hamburger menu, **account dropdown** behind the avatar) are not clipped. Dropdowns use a high **z-index** (e.g. `z-[200]`) above the sticky bar (`z-[100]`).

### Tablet layout (28 Sep 2026)

Audit on the live site (`https://www.optimalbreaks.com`) at real CSS widths, with touch emulation and `(hover: none)` / `(pointer: coarse)`. Tailwind 3 bands: **sm 640**, **md 768**, **lg 1024**, **xl 1280**. Fixes are classes and layout only — audio logic, hooks and data stay as they were. Screenshots from the pass sit in `tmp-responsive/` (gitignored).

| Piece | Before | Now | Do not |
| --- | --- | --- | --- |
| **Header** (`Header.tsx`) | Desktop nav from `lg`. At 1024 the row needs ~1180px: LOGIN ended at x=1031 and «TOP 100» shrank. It only sat flush at 1180. | Desktop nav from **`xl` (1280)**, links `whitespace-nowrap` + `shrink-0`. Hamburger (`xl:hidden`) through 1279. Those menu rows were already 44px tall at 768. | Move the desktop nav back to `lg`. |
| **Home deck** (`DjDeck.tsx`) | Three columns from `md`. At 768 the grid was 674px wide and each platter ~205px. | Two platters + horizontal mixer until **`lg`**. Three-column grid from 1024. | Switch the platters at `md`. |
| **Events compact** (`EventsExplorer` `CompactGrid`) | `grid-cols-3/5/7/10`, date and title at 9px. At 768: 7 columns, card 102×212. At 1133: 10 columns, card ~108px. | `repeat(auto-fill, minmax(9.25rem, 1fr))`, date and title **11px**. About 2 columns at 360, 4–5 at 768, ~7 at 1133. `COMPACT_POSTER_SIZES`: `(max-width: 700px) 46vw, 200px`. Borders, yellow/red footers and the two-line clamp stay. | Bring back a fixed column count, or drop the type under 11px. |
| **Mini player** (`MiniPlayerShell`) | One row from `sm`. At ~700px a long title truncated (441px of text in 313px). Page padding was a fixed `4.75rem` / `5rem` (~86px). At 390 the bar was **196px** tall and covered the footer credit by ~110px. | **Two rows until `lg`** (full-width title, then controls + time). One row from 1024: controls, title, time. Transport stays 40px until `lg`. Page padding is **`pb-[var(--ob-bottom-bar-h,12.5rem)]`** while the bar is up. The shell’s ResizeObserver writes `--ob-bottom-bar-h` from `offsetHeight` (that already includes the safe-area + 10px). The 12.5rem fallback covers the two-row bar until the effect measures it. | Restore a fixed rem padding. The bar height changes with the breakpoint and the home-bar inset. |
| **`.track-action-bar`** (`globals.css`) | `zoom: 0.86` below 640. Hit-testing did not match the paint: at 390px the visible + sat around x=173–205 while the clickable + was x=150–176, so tapping + opened share on rows with BPM + key. The border box also stuck out (right edge x=383 / 417 / 464 at 360 / 390 / 430) and `overflow-x: hidden` on `html` clipped the last buttons. | No zoom. `min-width: 0`, `max-width: 100%`. Below 640 the row stays inside the parent and **scrolls sideways** if play + BPM + key + save + share + Spotify + TIDAL + Beatport do not fit (scrollbar hidden, children `flex-shrink: 0`). Button order unchanged. From 640: `width: auto`, right-aligned, **`flex-shrink: 1`**, children `flex-shrink: 0`, wrap allowed. The Top 100 credit cluster keeps **`sm:min-w-[22rem]`**; `/charts` rows keep **`sm:min-w-[16rem]`**. On 21 Dec 2026, `flex-shrink: 0` plus PLAY FULL and IG/R/F left #39 *Control* on `/topalltimes` at **49px**, one letter per line. | Put `zoom` back. Put `+` first. Wrap the mobile row. Restore `flex-shrink: 0` on the desktop bar. |
| **Artist and label pages** (8 Dec 2026) | From `md` (768) the photo sat beside Top 10 and On Optimal Breaks. The button bar does not shrink (~400px) and the credit column fell to **0px**: the name read one letter per line. Bio and the black column also split at 768, so mix titles shattered. | Photo and name stay in a row from 768. The lists sit **below, full width**. On a track row, buttons stay under the title until `lg` (1024), same as My Tracks. Bio and the black column split from `lg`. | Put the lists back inside the photo column. Put `sm:flex-row` back on those rows. Split the bio into two columns at `md`. |

**Looked at, left as-is** (same pass): calendar day cells ~43×22 at 768; a busy-day modal fit and scrolled at 744px height (close control 36×36); 7–8px chips on the large and list event cards; mixer labels at 7px; deck prev/next at 16×16; mixes compact at 768 was 4 columns and did not overflow (YouTube link 9px); cookie settings fit and scrolled at 1133×744; the command palette empty state fit. **`/mi-cuenta` was not opened** (logged out). The charts promo modal did not open (timer / `localStorage`).

---

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Copy music to public folder

```bash
mkdir public/music
cp music/* public/music/
```

On Windows:

```cmd
mkdir public\music
copy music\* public\music\
```

### 3. Configure environment

```bash
cp .env.local.example .env.local
```

Edit `.env.local` with your Supabase credentials.

**Public (browser) key** — use either the legacy JWT **anon** key or the new **publishable** key (`sb_publishable_…`):

```
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
# or: NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

**Server-only elevated key** — Storage uploads, `createServiceSupabase()`, and **all** CLI upserts for artists/labels (`db:artist`, agents, `elegir-foto`, etc.) require the legacy **service_role** JWT or the new **secret** key (`sb_secret_…`). Data scripts do **not** use direct Postgres for those writes.

```
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
# or: SUPABASE_SECRET_KEY=sb_secret_...
```

Never put elevated keys in `NEXT_PUBLIC_*` or client-side code.

**Google Analytics 4 (optional)** — set **`NEXT_PUBLIC_GA_MEASUREMENT_ID=G-…`** in `.env.local` and Vercel so GA4 loads in production. Omit the variable to disable analytics entirely.

**Postgres URI** (optional) — **only** for `npm run db:migrate` / `db:seed` (`seed-supabase.mjs` runs SQL against the database). Artist/label agents, `db:artist`, `db:label`, photos, and similar tools use **Supabase HTTP API + service role**, not `DATABASE_URL`.

### 4. Apply database migrations

Run every file in `supabase/migrations/` on your Supabase project (SQL Editor or `npm run db:migrate` with Postgres configured). Use **lexical (alphabetical) order** so `004_*` runs before `005`–`011`. Notable: `005` (Storage), `006` (rich artist fields), `007` (admin role), `008`–`009` (featured + timeline artists), `010` (organizations + Raveart / Raveart Records + first event batch), `011` (extra Raveart rows aligned with [official gallery](https://www.raveart.es/galeria/)). See the **SQL migrations** table below.

Project scripts (if Postgres URI is configured):

```bash
npm run db:migrate
npm run db:seed
```

### 5. Updating artists (JSON upsert)

Files matching **`data/artists/*.json`** are **gitignored** (the live site reads **Supabase** only). Use JSON locally for upserts, agent output (`--json-only` / `--save-json`), or exports; fresh clones get an empty `data/artists/` folder except `.gitkeep`.

Recommended way to create or refresh **artist** rows without SQL or a dashboard:

1. Ensure migration **`006_artist_extended_fields.sql`** has been applied (adds `real_name`, `labels_founded`, `key_releases` on `artists`).
2. Add or edit a file under **`data/artists/`**, e.g. `data/artists/deekline.json`. Use `deekline.json` as the schema reference: bilingual bios, styles, essential tracks, related artists, labels founded, key releases (`title`, `year`, optional `note`), `socials`, `website`, `category`, `is_featured`, `sort_order`, etc. In **`bio_en`** / **`bio_es`**, separate paragraphs with a **blank line** (`\n\n` in the JSON string) so the artist page renders multiple paragraphs instead of one block.
3. Run:

```bash
npm run db:artist -- data/artists/your-slug.json
```

The script **upserts on `slug`**: updates an existing artist or inserts a new row.

**How the script connects**

| Mode | When it runs |
|------|----------------|
| **Supabase REST API** | Always for `db:artist` / `lib/artist-upsert.mjs`: `NEXT_PUBLIC_SUPABASE_URL` + **`SUPABASE_SERVICE_ROLE_KEY`** or **`SUPABASE_SECRET_KEY`**. |

The browser **anon / publishable** key cannot be used for this write path. **`DATABASE_URL` / `SUPABASE_DB_PASSWORD` are not used** for artist or label upserts from scripts (avoids blocked `db.*.supabase.co` on many networks). SQL migrations (`db:migrate`) still need Postgres credentials when you run them locally.

### 5b. Agent: generate artist profiles (OpenAI + optional SerpAPI)

By default the agent **UPSERTs into Supabase** via the **REST API + service role** (same path as **`npm run db:artist`**). Optional **`--json-only`** writes only `data/artists/<slug>.json`; **`--save-json`** upserts **and** saves a JSON copy (schema: [`006_artist_extended_fields.sql`](supabase/migrations/006_artist_extended_fields.sql)).

**Full documentation (batch mode, env vars, admin API, bulk sync):** [`docs/ARTIST_AI_AGENT.md`](docs/ARTIST_AI_AGENT.md).  
**All AI prompts and per-flow model defaults:** [`docs/AI_PROMPTS_AND_AGENTS.md`](docs/AI_PROMPTS_AND_AGENTS.md).

Editable system prompt: [`scripts/prompts/artista-agente-system.txt`](scripts/prompts/artista-agente-system.txt).

Requires **`OPENAI_API_KEY`** in `.env.local`. Defaults to **`gpt-5.6-terra`** with native **web_search**; override with **`OPENAI_MODEL`**. Optional **`SERPAPI_API_KEY`** ([SerpApi](https://serpapi.com)) as web fallback and for Google Images; if missing, the bio agent still searches via OpenAI.

```bash
npm run db:artist:agent -- plump-djs "Plump DJs"
npm run db:artist:agent -- some-slug "Artist Name" --notes research/artist-notes.txt
npm run db:artist:agent -- some-slug "Artist" --no-search --stdout
npm run db:artist:agent:all                    # regenerate and upsert every artist row in Supabase (slow / API cost)
npm run db:artist:ensure -- data/artists/deekline.json   # verify DB matches JSON; sync if not
```

Fact-check bios and URLs after generation. If you used **`--json-only`**, run **`npm run db:artist -- data/artists/<slug>.json`** to publish.

### 5c. Artist portraits (web search → Storage, repair, `public/images/artists`)

**Not** the bio agent: **`npm run db:artist:photo`** / **`db:artist:photo:repair`** use SerpAPI + OpenAI, validate downloaded bytes, upload to Storage, and UPSERT **`image_url`**. Slugs covered by **`data/artist-public-portrait-map.json`** + a file in **`public/images/artists/`** are skipped automatically (no wasted API calls) unless **`--force-rephoto`**. After adding local WebP + map entry, run **`npm run db:artist:sync-public-portraits`**. Full flags and admin API: [**`docs/ARTIST_AI_AGENT.md`**](docs/ARTIST_AI_AGENT.md) (section *Artist photos* / *Fotos de artista*).

**Bulk upsert (all JSON files in `data/artists/`)** — from repo root, PowerShell:

```powershell
Get-ChildItem "data\artists\*.json" | ForEach-Object { npm run db:artist -- ("data/artists/" + $_.Name) }
```

Git Bash:

```bash
for f in data/artists/*.json; do npm run db:artist -- "$f"; done
```

### 5d. Artist pages: Supabase vs Git, caching, placeholders

- **Source of truth for the live site** is the **`artists` table** in the Supabase project configured as `NEXT_PUBLIC_SUPABASE_URL` in Vercel (or locally). Committing JSON to Git does **not** update bios until an upsert runs against that project (**`npm run db:artist`**, the agent CLI by default, or admin save).
- **`npm run db:user-list`** inserts **starter** rows for many names (short placeholder copy in ES/EN). Replace those profiles with the agent (default UPSERT) or **`db:artist`** when you have a full JSON.
- **Caching:** artist pages read Supabase through **`createCachedSupabase()`** (Next/Vercel **Data Cache**, `revalidate: 300`), so DB publishes show on the public site within **≤ ~5 min**. `next.config.js` still adds **`Cache-Control` / `CDN-Cache-Control: no-store`** for `/[lang]/artists` HTML and the PWA **`public/sw.js`** does **not** cache HTML for paths containing **`/artists`**. The old `revalidate = 0` / `fetchCache = 'force-no-store'` segment config was **removed in Aug 2026**: it made every visit hit Supabase and helped exhaust the instance's Disk IO Budget (site-wide 504) — see *Performance → Supabase Data Cache for public reads*.
- **On Optimal Breaks accordion** (`ArtistFeaturedTracks`, `fetchArtistFeaturedPicks`): lists New Releases, pre-2026 digital archive (Beatport/Bandcamp) and archive YouTube (`chart_vinyl_tracks`). It does not list 40 Breaks. The artist counts when they are in **`artists[]`** *or* are the **remixer** (`mix_name` such as `Jem Haynes Remix`, plus Beatport `remixers[]` on import). Same helper as charts / Top 100: **`src/lib/remixer-credits.ts`**. A remixer-only credit used to live only in `mix_name`, so the accordion stayed empty (e.g. Jem Haynes / *I WANNA*). Generic labels (`Original Mix`, `VIP Remix`, `Breakbeat Remix`) do **not** invent an artist. The accordion is a **unique song list**: the same title + artists counts once even if it exists as a single and as an album cut (different Beatport IDs) or as Original Mix vs Instrumental. Catalog rows are **not** deleted (saves keep their UUIDs); the merge stores every copy in `relatedRefs` so the "+" still lights up. Named remixes stay distinct. Helper: `trackDisplayIdentityKey` in `src/lib/track-canonical-key.ts`. The **Beatport Top 10** «+» on the same profile uses those refs (`collectSaveRefsFromOnSitePicks`): a song already saved from On Optimal Breaks stays marked on the Top 10, including saves that have no `canonical_url`.

### 6. Run development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) — you'll be redirected to `/en` or `/es` based on your browser language.

---

## Sections

| Section | Route | Description |
|---------|-------|-------------|
| Home | `/[lang]` | Hero with DJ deck, timeline, featured artists, **up to 4 upcoming events** (see *Home — history timeline*), CTA |
| History | `/[lang]/history` | Origins, UK, US, Andalusia, Australia, decline, digital era |
| Artists | `/[lang]/artists` | Directory from Supabase (or featured fallback); **large / compact / list** views + filters |
| Labels | `/[lang]/labels` | Record labels that shaped the sound; **three listing views** when data exists |
| Organizations | `/[lang]/organizations/[slug]` | Promoter / umbrella org: related labels, event archive and upcoming (e.g. `raveart`) |
| Events | `/[lang]/events` | Festivals, club nights, iconic past events, upcoming; **three listing views** |
| Scenes | `/[lang]/scenes` | Breakbeat by territory; **three listing views** |
| Blog | `/[lang]/blog` | Editorial layer: essays, comparisons, retrospectives |
| Mixes | `/[lang]/mixes` | Essential mixes, classic sets, radio shows; **three listing views**; year / platform / search filters; **lazy embeds** (see *Directory listing views* → Mixes) |
| Parkineo | `/[lang]/parkineo` | Breakbeat producers contest first, then sessions from DJs who are **not** artist profiles. Contest (19 Dec 2026; open since 28 Dec 2026 to anyone who produces breakbeat: already releasing on a label does not close the door; the track must still be unreleased; the `/parkineo/concurso` blurb reads **Breakbeat producers**, never “no label yet”; the admin sees the same share row as other pages, with **R**, **F** and **FÁBRICA**: FÁBRICA orders or remakes the contest reel, and once it reads **✓ FÁBRICA** R downloads that MP4 and copies the Instagram caption): three labels, **Dirty Kitchen Rave**, **Frequency Fusion** and **Samay Records**, three winners, all equal (no first, second or third prize; each publishes on a label as the labels agree); phases: **20** go through, then **10**, **5** and **3**, then a **final**; labels and judges always listed alphabetically; one track per producer and phase; no fixed closing date — admin opens/closes submissions and voting and advances the cut at `/administrator/concurso`. Contest MP3s stay off `/parkineo/concurso` until an admin publishes them at `/administrator/concurso` (menu **Parkineo Concurso**). When a track enters the live phase, the account gets an email asking them to share the standings so people can vote (`parkineo_contest`, migration **120**); a failed email does not undo the publish. `/administrator/concurso` follows the same model as the site, one table per phase (20 Dec 2026). On top, the live phase with its tracks and votes, and two switches: submissions and voting. Tabs: queue, “Phase N · live” (the league table, same order as the site), one “Phase k · closed” per phase already passed, out of contest (published with no phase: pre-contest tracks and withdrawn ones), rejected and jury. The table also shows how many public ratings each track has; that number never reaches the site. The ⋯ button on a row opens download, account, withdraw and reject. A track from a closed phase does not move to another one: rejecting it takes it off the site and keeps its phase. “Pasar el corte” first lists who goes through and who stays, and is disabled while that phase has a queue or no tracks. Advancing the cut does not delete any track or vote: the track keeps the phase it competed in, and its ratings stay on `parkineo_track_votes`. Who goes through is stored in `parkineo_contest_advances` and sends a new track. The public standings carry one table per phase (20 Dec 2026): the live phase on top, the only one that can be voted, and the closed phases below it, newest first, with the same columns. There will be five in the end. A closed table has no stars: its last column says **Through** or **Out**. A closed phase with no tracks is not drawn. Each contest card has **Descargar archivo** (admin only) so the original file can be sent to someone who does not open the panel; sessions are validated at `/administrator/parkineo` (menu **Parkineo Sesiones**). Tracks sent before 17 Dec 2026 do not enter phase 1 on their own. Pages: `/parkineo` (summary + upload), `/parkineo/detalles-concurso` (full rules), `/parkineo/concurso` (league standings: shared rank on ties, cut zone, vote counts; own vote updates immediately without reordering). Phase ladder on the contest and rules pages. `/parkineo/concurso` opens with a mini banner of the three prize labels (`ParkineoContestLabelsMini`: logo and name, each to its profile); on mobile it sits above the buttons. Below the phase ladder and before the standings, **Featured participants** (`ParkineoContestFeatured`, 29 Dec 2026) shows a square card (large photo on top, name centered below) for each published producer whose contest name matches an `/artists` profile. The grid matches the phase cards (2 / 3 / 5 columns). Under the heading, a short note says they are highlighted because they already had a profile before the contest, and thanks them for taking part. Cards follow the `/topalltimes` artist board (saves, then fans, then tracks); a profile with no saves on that board sits after. That name in the table links to the profile. A producer with no profile stays plain text. `claimed_by` is not sent. Next to the producer, on `/parkineo/concurso` and `/administrator/concurso`, a flag appears when the country is known (artist profile or account profile). No country, no flag. `/parkineo` opens with a black two-button banner (contest / breakbeat sessions, no session count). OG card for both contest pages: `public/images/opengraph/sections/parkineo-concurso[-en].png` (`npm run og:concurso`). The headline reads **CONCURSO PRODUCTORES BREAKBEAT** (English: **BREAKBEAT PRODUCERS CONTEST**). After redrawing it, bump the `?v=` on `parkineoContestOgImage` or Facebook keeps the previous picture. One live track (MP3, WAV or M4A, 1–15 min) per producer and phase, private bucket `parkineo-tracks`. A remix with vocals from a copyrighted track, or any third-party vocal or sample without permission, does not go in at any phase (20 Dec 2026): the track plays on the site once published and the prize is a label release; own or licensed vocals, licensed samples and authorised remixes are fine. It is in the rules, the form summary and the checkbox the producer ticks. The original file is stored as uploaded: a WAV is not converted to MP3. Caps: MP3 25 MB, M4A 50 MB, WAV 250 MB (migration **119**). The file picker uses `accept=".mp3,.wav,.wave,.m4a"`: on iPhone, a MIME such as `audio/mpeg` or `audio/*` greys out or hides files in Files. A contest rating is half a star to five, in half-star steps (migration **116**), not a chart «+», and it does not enter the Top 100. Nobody votes for their own track (migration **113**). The users column is the public average; Optimal Breaks, Godino, Jan-B, Samay Records, Frequency Fusion and Dirty Kitchen Rave add their full rating (migrations **115** and **117**). Dirty Kitchen Rave is bound to `afghanheadspin@gmail.com` and Samay Records to `tonylizana@gmail.com`; Frequency Fusion is still unbound. The league table, also on mobile, shows that average, each qualified rating and the total. Header marks (users icon and logos) are all circles. Rows: orange for the leader, yellow inside the cut, white outside. The tie-break on total is internal (see `compareParkineoContestPoints`); the public pages do not show or explain it, and the rating count of each track is not sent to the browser. The box above the table reads **Votes** (20 Dec 2026): how many ratings count in the live phase, public and jury. It used to add up the totals and read Points. Sessions: public list (large / compact / list; compact by default), a heart saves the session in favorites without showing a count, login required, SoundCloud / YouTube / Mixcloud link, mobile number (admin-only, WhatsApp link in the queue), 15 min–3 h, nothing live until an admin publishes it. Publishing emails the account. Play uses the same bottom preview bar as a charts week. Not mixed into `/mixes`, no artist row. Account: `/[lang]/mi-cuenta/parkineo`. Admin also shows listens, hearts and track marks (one play per browser tab; nothing before 8 Nov 2026 was stored). Migration **112**. |
| Charts | `/[lang]/charts` | *New Releases* (2026, by release week) and *Archive Picks* (by year); teaser card linking to **Community Top**. 40 Breaks is not listed. |
| Community Top 100 | `/[lang]/topalltimes` | All-time ranking of **"+" saves** (My Tracks): artist board (10 visible, load more to 50, weekly ▲/▼/NUEVO; remixer names count) + top 100 tracks. API `GET /api/public/charts/community-monthly` (chunked `.in()` so every hydratable save counts) |
| Admin Awards | `/[lang]/administrator/awards` | Admin-only BreaksPoll desk over the same «+». Default cut = current release year, public lists — **not** the home Saved Tracks total. `GET /api/admin/awards` |
| Admin Escuchas | `/[lang]/administrator/escuchas` | Same board as Awards, ranked by `track_play_events` since 6 Oct 2026. `GET /api/admin/escuchas` |
| Dashboard (overview) | `/[lang]/dashboard` | User area landing: summary cards + **Breakbeat DNA** (`breakbeat_profiles`, private RLS — **064**) — requires login |
| My account — sections | `/[lang]/mi-cuenta/favoritos`, `.../vistos-en-vivo`, `.../eventos`, `.../resenas`, `.../mixes`, `.../tracks`, `.../almas-gemelas`, `.../artista`, `.../perfil` | Each user area lives in its own page (no in-page tabs). Legacy `/dashboard?tab=xxx` URLs redirect automatically. Soulmates + privacy toggle: [`docs/USER_ENGAGEMENT.md`](docs/USER_ENGAGEMENT.md). |
| Artist area (verified) | `/[lang]/mi-cuenta/artista` | Claim your artist identity (search catalog or request a new profile), verification status, toggle **accepts_bookings**, booking inbox and sent requests. Public **REQUEST BOOKING** button shows on the artist page only when `accepts_bookings = TRUE`. The claimed artist sees **MY INBOX** on their public page instead, plus a badge in the header / My Breaks tabs. New requests also email the claimed account. Approving a claim emails the artist (profile verified; bookings stay off until they toggle Open). Admin: `/[lang]/administrator/claims` + `/[lang]/administrator/bookings`. Spec: [`docs/GUIA_IMPLEMENTACION_BOOKINGS.md`](docs/GUIA_IMPLEMENTACION_BOOKINGS.md) |
| My Tracks (public) | `/[lang]/u/<userId>/tracks` | Shareable read-only version of a user's saved-tracks list; third-party visitors can play/sort/filter and save tracks to **their** list. |
| Login | `/[lang]/login` | Supabase auth (Google OAuth + email/password sign up & sign in, forgot password → email link) |
| Reset password | `/[lang]/reset-password` | New password after recovery email; session created by `/{lang}/auth/confirm` (or repaired via `/{lang}/auth/callback` → confirm) |
| Privacy / Terms / Cookies | `/[lang]/privacy`, etc. | Legal pages |
| About | `/[lang]/about` | Project manifesto, contact, collaborate, submit |
| Administrator | `/[lang]/administrator` | Admin-only CRUD + image upload (`profiles.role = admin`); not linked from public nav |
| Admin users | `/[lang]/administrator/users` | Auth + profiles. Counts open an engagement drawer (internal `?play=` links; Beatport Top 10 → ficha). Search: email + name + username. Editorial marks on `/users/[id]`. |
| Collaborators | `/[lang]/administrator/colaboradores` | What each collaborator confirmed in the editorial chat and what is still published. |
| Admin conversational agent (PWA) | Floating 💬 widget (`AdminCaptureFab`) / `/[lang]/administrator/chat` | Tools → stage → **Confirm**/«yes»; flyer dates without year → next future. See [`docs/ADMIN_CHAT_CAPTURA.md`](./docs/ADMIN_CHAT_CAPTURA.md) |

---

## Global search (⌘K / Ctrl+K)

The `CommandPalette` (magnifier icon in the header, keyboard shortcut **⌘K** / **Ctrl+K**) hits **`/api/search`** (`src/app/api/search/route.ts`) and merges results from **nine origins** into a single list. The goal is to **favour music playback**: if you search an artist name, every track of theirs that sits in any chart must appear so you can click → jump → hear.

### What it searches and where

| Type | Table / source | Columns (`ilike`) |
|------|----------------|-------------------|
| `artist` | `artists` | `name`, `name_display`, `slug` |
| `track` | `chart_featured_tracks` (New Releases and digital archive) | `title`, `mix_name`, `label`, `artist_names_text` (migration **051**) |
| `track` | `chart_vinyl_tracks` (Archive Picks, YouTube) | same columns |
| `track` | Profile Top 10 (`artists.beatport_top_tracks` / `labels.beatport_top_tracks`) | title inside the JSONB; the hit links to the profile |
| `mix` | `mixes` | `title`, `artist` |
| `event` | `events` | `title`, `slug`, `city`, `venue`, `lineup_text` (migration **052**: flattens `lineup text[]` + `stages[].lineup` into a `STORED GENERATED` column) |
| `label` | `labels` | `name`, `slug` |
| `scene` | `scenes` | `title`, `slug`, `city` |
| `post` | `posts` | `title`, `slug` |
| `organization` | `organizations` | `name`, `slug` |

Several words are **AND**ed, and each word may hit a **different** column of the same row. A fragment counts when a word **starts** with it (`ondamik` finds Ondamike). It does not match in the middle of another word (`skin` does not match Ruskin). A single letter is kept only next to a longer word, and it must be the **whole** word (`ricky b` matches Ricky B Mixin, not Ricky Tuff, Ricky Ricardo or Ricky Ranking; `b` does not match Blind, Boogs or Br8kn). Vowels and a lone `y` are ignored (`a`, `e`, `i`, `o`, `u`, `y`). `dj tortu skin` finds the track **Skin** by DJ Tortu (`skin` in `title`, `dj` and `tortu` in `artist_names_text`). The whole phrase does not have to sit in one field.

An article or a joiner (`the`, `el`, `la`, `vs`, `feat`…) is not required when another word is present: `the rockafeller skank` finds **Rockafeller Skank** even though the stored title has no «The», and `sharp shooter zinc` finds **Super Sharp Shooter** when the first word is missing. Apostrophes, hyphens and accents do not change the search (`dont dream` = Don't Dream, `dfast` = D-Fast, `herve` = Hervé). If the artist name, without an article and without a leading DJ/MC, fits inside the query, the profile is returned too even when a song title sits next to it (`prodigy breathe` → The Prodigy and the track Breathe). Tracks are ordered by closeness: a title that matches in full ranks above one that only shares a word.

### Presentation rules

- **Group order in the UI** (music first): `artist → track → mix → event → label → scene → post → organization`.
- **Future vs. past events:** past events are **discarded by default**. They only show up when the query is clearly event-centric (i.e. every other result type is empty): in that case past editions are included too. Otherwise only **upcoming** events appear (`date_start >= today`, asc).
- **Date chip on events:** next to the type chip the UI renders `formatEventDate` in **yellow** for upcoming (`is_upcoming: true`) and **red** for past.
- **Track deduplication:** the same song can appear in New Releases and in the archive. Dedupe key is `normalize(title) | normalize(mix_name) | normalize(first_artist_name)` and priority is **`chart_featured_tracks`, then `chart_vinyl_tracks`**. Public search does **not** query `chart_tracks`. A track already returned from `/charts` is not repeated from a profile Top 10. The `href` points at a row that exists in the DOM.
- **Artwork:**
  - **Tracks** → `next/image` with Beatport `artwork_url` (the Next.js image proxy sidesteps hotlink/CSP).
  - **Mixes** → the mix’s own cover (YouTube/SoundCloud) is **ignored**; we always prefer the artist photo first, and fall back to **`/images/disco_optimal_breaks.webp`** if no artist image exists.
  - **Artists** → `displayArtistImageUrl` (same helper used elsewhere on the site).
- **Rate limit:** 120 requests/min per IP (per instance), `429` on excess.

### Deep-linking on click

The `href` values returned by the API carry both a **hash** and **`?play=1`** so the destination view opens the right accordion, scrolls to the exact row and starts playback:

- `/{lang}/charts#chart-row-<id>?play=1` — New Releases and digital archive (`ChartView`).
- `/{lang}/charts#chart-vinyl-row-<id>?play=1` — YouTube archive picks (the iframe starts on play).
- `/{lang}/mixes#mix-<id>?play=1` — `MixesExplorer` (direct MP3/SoundCloud, YouTube via autoplay).

The `useEffect` in `ChartView.tsx` listens for hash + `play`, expands the matching year/week accordion, scrolls, highlights the row and triggers play. When done it strips `?play=1` via `history.replaceState` so a refresh doesn’t fire playback again. A second hit that stays on the same page (another track, including one in the week already open) does not go through the Next router — that navigation neither remounts the view nor fires `hashchange`. The palette rewrites the URL and emits `SEARCH_NAV_EVENT` (`publishSearchNavigation` in `share-track.ts`). The same signal covers `/mixes` and a second Top 10 track on the artist or label page already open.

### Per-track sharing (open + tap-to-play on Optimal Breaks)

Every song surface (`ChartView`, `TracksSection` and `BeatportTopTracks`) renders a tiny 🔗 button per row — `TrackShareButton` (`src/components/TrackShareButton.tsx`) — that uses `navigator.share` on mobile and `clipboard.writeText` (with ✓ feedback) as fallback. URL shapes:

- `/{lang}/charts?week=<YYYY-MM-DD>&play=chart:<uuid>` — old **40 Breaks** save or share link. The section is not listed; the link still opens the tap-to-play modal.
- `/{lang}/charts?week=<YYYY-MM-DD>&play=featured:<uuid>` — **New Releases** row in a specific edition.
- `/{lang}/artists/<slug>?play=beatport:<beatportId>` / `/{lang}/labels/<slug>?play=beatport:<beatportId>` — row inside the **Beatport Top 10** of a profile (stable `beatportId` extracted from `beatport_url`).

`parsePlayParam` in `src/lib/share-track.ts` normalises the three shapes plus the legacy `?play=1` (and `vinyl:<uuid>` for in-app deep links). The public 🔗 button does **not** emit a vinyl URL. If a `?play=vinyl:<uuid>` link still arrives, `SharedTrackLanding` plays the YouTube embed inside the dialog (see *Direct landing on `/charts`*). The **admin users drawer** still uses internal `?play=` for live vinyl rows and **must** send `beatport_top` saves to `/artists|/labels/<slug>?play=beatport:<id>` (`buildBeatportTopInternalPath`), never to Beatport.com.

**Artist shortlinks (`/a/<slug>`).** Instagram story stickers (and other length-limited fields) reject the full canonical URL. Every artist page's SHARE row includes a **✂ SHORT** button that copies `https://www.optimalbreaks.com/a/<slug>`; the middleware (`src/middleware.ts`) 307-redirects it to `/{locale}/artists/<slug>` using the visitor's `OB_LOCALE` cookie / `Accept-Language`. SEO canonical URLs are untouched (the redirect is temporary and the sticker traffic lands on the real page).

**Shortlink scope — closed decision (Aug 2026).** `/a/<slug>` is short enough; do **not** shorten further. Meta publishes no official URL length limit: the story sticker accepts ~2,048 chars in practice, the profile link field likewise (the 150-char cap is bio *text* only), and the "Sorry, this link is too long" error is a flaky app bug / spam heuristic (typically UTM-laden URLs), not a real character count. Discarded on purpose: **root-level random codes** (`/x7k2…` would need a code↔slug table plus a DB lookup inside the middleware on every request — forbidden after the Disk IO incident — and would collide with locale-prefix routing) and **buying a short vanity domain** (bit.ly-style; extra cost/maintenance for a handful of characters Instagram doesn't care about). If the sticker complains again: paste the URL with no extra params/text and use the sticker's custom label. The `/a/` pattern is artist-only today; extend it deliberately (e.g. `/l/` labels) rather than generalising blindly. Perspective note: the actual saving was only ~9 characters; the shortlink's real value is that it is **speakable and memorable** ("optimalbreaks.com/a/ctrl-z") and **language-neutral** — one link works for both ES and EN fans.

**Server OG overrides.** `generateMetadata` on `charts/page.tsx`, `artists/[slug]/page.tsx` and `labels/[slug]/page.tsx` reads `?play=` during SSR: if it resolves to an actual track it rewrites `og:title` (`"Title (Mix) — Artists"`), `og:description` (`"Listen to this track on Optimal Breaks · Label · Year"`) and `og:image` (the track `artwork_url`), falling back to the normal profile/chart OG when it doesn't. So sharing a link on WhatsApp/X shows the **song** as the preview, not the generic chart or profile card.

**Shared links: modal, NEVER autoplay (product rule, Sep 2026).** A shared link does **not** call `audio.play()` on landing. The **receiver's tap** starts playback — a real user gesture, so it behaves the same on desktop and mobile. The old pattern ("attempt autoplay, show the modal only when the browser rejects with `NotAllowedError`") **never showed the modal on mobile**, because WebKit rejects the `pause()→src→play()` sequence with `AbortError`, not `NotAllowedError`. The only flow that still auto-starts is the global search (⌘K → `#chart-row-<id>` + `?play=1`, an in-session gesture); if that attempt is blocked with `NotAllowedError`, `DeckAudioProvider` flips `previewBlocked` and renders its **`PreviewAutoplayOverlay`** whose tap calls `togglePreview()`. Do **not** change the share URL formats — links already published on Instagram must keep working.

**Direct landing on `/charts` (28 Sep 2026).** `?play=chart:|featured:|vinyl:<uuid>` is resolved on the server by **`resolveSharedLanding`** (`src/lib/shared-track-landing.ts`) through **`createCachedSupabase`** (same 300 s public Data Cache as the rest of `/charts`). `charts/page.tsx` paints **`SharedTrackLanding`** (`src/components/SharedTrackLanding.tsx`) **before** the Suspense fallback «Cargando los charts», so the popup is in the first HTML. It does not wait for the outline, for ChartView’s JavaScript, for `?kind=locate`, or for a whole archive year to download.

| Status | What the receiver sees |
|---|---|
| `audio` | ▶ **TOCA PARA ESCUCHAR** (or **ESCUCHARLO ENTERO** when `full_audio_url` is set). Tap plays in the global preview engine. |
| `video` | YouTube plays **inside** the same dialog (`LazyYouTubeEmbed`). The dialog stays open. Copy: «Toca el vídeo para escucharlo.» |
| `no_audio` | The row exists but has no in-page source. Offers **ESCUCHAR EN LA TIENDA**. |
| `missing` | Unknown or unpublished id. «Este tema ya no está disponible.» |
| `null` | No valid `?play=`, or the Supabase read failed. No server popup; ChartView keeps its previous deep-link flow. |

The playable URL is the same order as `buildFeaturedBundle` / `previewAudioSrc` in ChartView: a Bandcamp row with `link_url` uses `/api/bandcamp-preview` even when `sample_url` is null; otherwise `full_audio_url`, otherwise the proxied Beatport sample. A published featured row with neither sample nor full audio **and** a Bandcamp link still offers in-page play, not the store button. `no_audio` is the case with no source at all. Joins use `chart_editions!inner(...)`; generated Supabase types need a cast (`as unknown as`) — do not drop the join.

Until hydrate the button reads **CARGANDO…** and is disabled (`useSyncExternalStore`: server `false`, client `true`). That avoids a play control that cannot play yet, without `setState` inside an effect.

**Queue, without a second popup.** The tap plays that one track (`1 / 1`) through the gated hook, which unlocks audio inside the gesture (`primePreviewInGesture`). ChartView receives `sharedLandingHandled` and must **not** arm `TapToPlayOverlay` or the vinyl tap intent — that stacked a second «Toca para escuchar». When the week or year arrives it registers the full bundle on **`shared-track-bus`** (`registerSharedBundle`) and calls **`extendPreviewQueue`**. That call only replaces queue, index and group: it must not `pause()`, change `src`, call `play()`, reset progress, or resume a track the listener already paused. The bar counter moves from `1 / 1` to `N / total`, and ⏭ advances inside that week or year. This holds whether the tap happens before the section has loaded or after. `?play=chart:` (40 Breaks, not listed on the public page) stays a one-track queue (`sectionKey` `shared-chart-<id>`); there is no public row to scroll to. Featured and vinyl still open the week or year, strip `?play=` with `history.replaceState`, and scroll to `chart-row-<id>` / `chart-vinyl-row-<id>`. Once the track has actually played, the dialog closes for good (`played`): pause, a later track change, or the 12 s retry must not bring it back. While it is still open it stays above the engine overlay (`previewBlocked`, `z-95`).

**Cookie banner vs the play button.** The layout `<main>` is `relative z-[1]`. A dialog with `z-[205]` painted inside it loses to the cookie banner (`CookieBanner`, `z-[200]`, a sibling of that main). On a 375×667 first visit (`ob_consent` absent) the banner covered the centre of the play button. After hydrate, `SharedTrackLanding` **portals to `document.body`** so `z-[205]` is real. The first HTML still contains the dialog inline (the portal only runs once `useHydrated()` is true). Do not drop the portal, and do not lower the overlay under `z-[200]`. Artist and label profiles (`?play=beatport:<id>`) still use **`TapToPlayOverlay`** (`BeatportTopTracks`, `pendingTapPlay`). That flow does not go through `SharedTrackLanding`.

**Shared-track landing on `/charts` — instant modal, in-gesture audio, queue that grows without cutting (28 Sep 2026).** Since `/charts` loads by sections (outline first, tracks per week/year on demand), a shared `?play=featured:|chart:|vinyl:<id>` can no longer wait for `ChartView` to find the row. The flow is now:

- **Server resolves the track** in `src/lib/shared-track-landing.ts` (`loadSharedLanding`: one light, cached query by id via `locateChartTrack`) and `charts/page.tsx` renders **`SharedTrackLanding`** (`src/components/SharedTrackLanding.tsx`) in the initial HTML, **outside** the charts `<Suspense>` — the receiver sees title, artwork and the red **▶ TAP TO PLAY** button before the week list exists. Statuses: `audio` (preview or full track in the global player), `video` (vinyl → YouTube plays inside the modal), `no_audio` (store link offered), `missing` (clear message, never silence). The landing builds the **same `rowKey`, `sectionKey` and `src`** that `ChartView` builds for that row, so both sides talk about the same track. After hydration the dialog is portalled to `document.body` (the `<main>` `z-[1]` stacking context let the cookie banner cover the play button on mobile).
- **The tap plays inside the gesture.** `src/lib/audio-unlock.ts` keeps the shared preview `<audio>` (and mix/deck elements + `AudioContext`) at module level; `usePreviewAudioGated` calls `primePreviewInGesture(src)` synchronously in the click, so iOS/PWA never treats the later `play()` as autoplay. `DeckAudioProvider` **adopts** that element (`wiredAudioEls`, `previewSrcEquals` avoids re-assigning `src`) when its `import()` finishes and `PendingActionRunner` replays the pending `playPreviewQueue`.
- **The week arrives → the queue grows, the audio is not touched.** New engine API **`extendPreviewQueue(items, index, groupKey)`** (exposed in `PreviewAudioApi`, `usePreviewAudio`, `usePreviewAudioMaybe`, `usePreviewAudioGated` → no-op without engine): it only updates queue/index/group (state + refs) and preloads the next track — no `pause()`, no `src`, no `play()`, no progress reset, no watchdog, no `claimAudio`, no `logTrackPlay`. It refuses if the current `rowKey` differs and keeps the playing `src` if the bundle's differs. `ChartView`'s `sharedHandoff` effect calls it when its bundle for that week/year lands (also when the user already **paused** — the queue grows, playback does **not** resume); `SharedTrackLanding` has an idempotent fallback effect for the race "section registered in `shared-track-bus` before the engine had our track". Counter goes `1 / 1` → `N / total` with the time untouched; ⏮/⏭ and auto-advance work over the full week.
- **Start watchdog never restarts a playing track**: `armPreviewStartWatchdog` treats `!paused && !ended && (currentTime > 0 || readyState ≥ 3)` as "already playing", both when arming and when the 4 s timer fires.
- **Once it has played, the modal is gone for good** (`played` derived during render). Pausing, skipping or stopping later never brings it back nor shows the 12 s "did not play · retry" offer (that offer is only for a tap that never produced sound).
- **Root cause of the "cuts when the list loads" bug was server-side:** `src/lib/audio-upstream.ts` (`streamAudioUpstream`, used by `/api/audio-proxy` and `/api/bandcamp-preview`) passed `AbortSignal.timeout(10_000)` to `fetch`, and that signal keeps aborting **while the body is being piped**. A 2–5 MB sample taking > 10 s on 4G died mid-stream (`failed to pipe response` / `TimeoutError` in the Vercel log) → `<audio>` `error` → the player stopped (queue of 1) or reloaded the track — coinciding in time with the week list arriving, which pointed at the wrong suspect. The timeout now covers **only the headers phase** (`AbortController` cleared right after `fetch` resolves); once headers are in, the stream flows with no time limit. Do not put a whole-request timeout back on audio streams.

**Shared links never go mute (rescue fallback).** Beatport Top 10s rotate on every re-scrape, so an old `?play=beatport:<id>` can point at a track no longer in the ficha's current JSONB. **`findBeatportTopFallbackTrack`** (`src/lib/beatport-top-fallback.ts`, server-only) recovers it from `chart_tracks` → `chart_featured_tracks` → any user's `beatport_top` save **snapshot** (service role), and the artist/label pages pass it to `<BeatportTopTracks fallbackTrack>`: same tap-to-play modal, single-track queue, no extra row. The OG override uses the same helper. Details in `docs/USER_ENGAGEMENT.md` (*Shared links never go mute*).

**Cover art in the overlay.** Beatport artwork URLs must not be loaded with a raw `<img>`: their CDN often returns **403** when the browser sends a non-Beatport `Referer`. The overlay therefore uses **`next/image`** (`fill`, `sizes`) so the request goes through **`/_next/image`** — same pattern as chart rows and `BeatportTopTracks`. Hostnames must remain allowed in `next.config.js` → `images.remotePatterns`. If the image still fails, `onError` swaps the thumbnail for a neutral **♪** placeholder instead of the broken-image icon. The shared `TapToPlayOverlay` uses a plain `<img>` with an ordered `artworkCandidates` list instead (proxied URL first via `proxyCatalogArtworkForDisplay` → `/api/og/image-proxy`, then the raw artwork, ♪ placeholder last), stepping to the next candidate on error.

### Key files

- `src/app/api/search/route.ts` — REST API (parallel queries, dedupe, ordering).
- `src/components/CommandPalette.tsx` — palette UI (keyboard shortcuts, groups, rendering).
- `supabase/migrations/051_chart_tracks_artist_names_text.sql` — `artist_names_text` generated from JSONB `artists` on the three chart tables.
- `supabase/migrations/052_events_lineup_text.sql` — `lineup_text` generated from `events.lineup` + `events.stages[].lineup`.

---

## Global audio system (`LazyDeckAudioProvider` + `DeckAudioProvider` + `claimAudio`)

All audio in the app is owned by a single provider — **`DeckAudioProvider`**, loaded **lazily** through **`LazyDeckAudioProvider`** in `src/app/[lang]/layout.tsx`. Until the engine loads, UI surfaces use **gated hooks** (`usePreviewAudioGated`, `useMixAudioGated`, offline deck controls in `DjDeck`) that call **`requestLoad(action)`** on first Play. Once mounted, the provider exposes **three mutually-exclusive modes**:

| Mode | Origin | Visible component |
|------|--------|-------------------|
| `deck` | Home DJ deck (4 pads) | `DJDeck` + provider's `MiniDeckBar` |
| `mix` | SoundCloud / YouTube mix | provider's `MiniDeckBar` |
| `preview` | Chart song previews (New Releases and archive on `/charts`), Beatport Top 10 on artist/label pages, **My Tracks** page (own or shared). A SoundCloud **single** on `/charts` uses this same bar (hidden widget), not `mix`. | provider's **`MiniPreviewBar`** (persists across route changes) |

### Persistence across navigation

The **`preview` mode is global**: the queue (`PreviewTrack[]`), the current index, the real `<audio>` element and the now-playing UI all live inside `DeckAudioProvider`. Consumer components (`ChartView`, `BeatportTopTracks`, `TracksSection`, `CommunityMonthlyTop`) **no longer have their own `<audio>` or floating bar** — they call `playPreviewQueue` / `togglePreview` / `stopPreview` via **`usePreviewAudioGated`** (which delegates to **`usePreviewAudio`** once the engine is mounted). This means if you start a preview on `/es/artists/adam-freeland` and navigate to `/es/charts` or `/es/mi-cuenta/tracks`, **audio keeps playing** and the `MiniPreviewBar` stays visible (for Beatport/Bandcamp samples). YouTube embeds (vinyl tracks) still stop on navigation since they're third-party iframes.

A **reload** is not a client navigation: React state starts empty, and the `<audio>` (`new Audio()`, not in the DOM) can keep playing with no bar. Since 17 Oct 2026 the queue is stored in `sessionStorage` (`ob_preview_session`) and the engine paints the bar again on load. `pagehide` pauses the element when the document actually leaves (not when it enters the back-forward cache). If the browser blocks resume, the bar is there and «Toca para escuchar» continues the track.

### How mutual exclusion works

1. **`claimAudio(source)`** dispatches a `CustomEvent` named **`ob-audio-claim`** on `window` with `{ detail: { source } }`. The provider itself calls `claimAudio` when switching modes.
2. The provider pauses the non-matching modes when a claim is received. Only one of `deck` / `mix` / `preview` plays at a time.
3. The type **`AudioClaimSource`** still accepts legacy aliases (`chart-preview`, `chart-playall`, `beatport-top`, `my-tracks`) for backward compatibility — they all map to the new `preview` mode.

### Per-row Play/Pause is a real toggle (not a restart)

**Invariant (Aug 2026):** a row's ▶ button that turns into a **`❚❚`** must actually **pause** the track — clicking it again resumes from the same position. It must **never** re-launch the queue (which restarts the song from 0:00 and looks like "the pause button doesn't stop playback"). The reported symptom was on Firefox but the bug was cross-browser: the row handler always called `playPreviewQueue` instead of toggling.

- **Correct pattern:** if the clicked row is the one currently playing in this group (`previewGroupKey === sectionKey && previewQueue[previewIndex]?.rowKey === rowKey`), call **`togglePreview()`**; otherwise `playPreviewQueue(bundle, idx, groupKey)`. The `❚❚` icon is shown only when `isActive && previewPlaying` (paused → `▶`).
- **Surfaces that must keep this:** `ChartView` (New Releases and archive), `CommunityMonthlyTop` (`/topalltimes`), `BeatportTopTracks` (artist/label Top 10), `ArtistFeaturedTracks` (profile picks). `TracksSection` (My Tracks) and `ArtistShowcase` already toggled correctly and are the reference implementation.
- **Mix cards** (`MixesExplorer.MixPlayButton`, dashboard `DashboardMixPlayButton`): the **`■ STOP`** label must call **`stopMix()`** (not `playMix` again). `useMixAudioGated` exposes `stopMix` / `toggleMixPlayback` for this.

### Embed coordinator & mobile consistency (`src/lib/youtube-play-coordinator.ts`)

Third-party iframes (YouTube vinyl rows, `/mixes` cards, dashboard saved-mix cards, **SoundCloud visual widgets**) live outside the provider, so a module-level singleton coordinates both worlds — **only one audible source site-wide**. Invariants added in Aug 2026 after the mobile/PWA consistency fixes (wrong track playing, two sources at once after backgrounding, lock screen opening the wrong app):

- **Every embed goes through the coordinator.** YouTube via `requestYouTubePlay` / `registerYouTubeEmbed` (all `autoplay` mounts call `requestYouTubePlay` first); SoundCloud visual widgets via **`useSoundCloudExclusivePlayback`** (in `SoundCloudVisualEmbed.tsx`): the Widget API `PLAY` event claims the slot and registers a `pause()` stopper. The dashboard `YouTubeIframe` (`user/shared.tsx`) delegates to `LazyYouTubeEmbed` — do **not** reintroduce raw uncoordinated `<iframe>`s.
- **Request→mount race is closed.** `stopAllYouTube()` remembers which slot the global player evicted; if that slot's iframe registers *late*, it stops itself instead of re-silencing the preview the user just started (the last user action always wins).
- **Preview keepers respect embeds.** The `visibilitychange` resume, the 10 s keeper interval and the start watchdog in `DeckAudioProvider` all check **`getActiveYouTubePlayId()`** and never auto-`play()` the preview `<audio>` over an active embed.
- **Audio-focus interruptions behave like a real music app (`previewInterruptedRef`).** If the OS pauses us **after we were already hidden for >1 s** (music was playing in the background and another app grabs the speaker — WhatsApp voice note, a call), we mark interrupted **immediately** and **do not** call `play()`. On mobile that `play()` succeeds and steals audio from WhatsApp (the ~2 s cut). The single ~1.5 s retry is **only** for the pause that coincides with going to background / lock (OS throttling); if that `play()` is rejected we also back off. Once interrupted, neither the keeper nor the `visibilitychange` resume revive it — the user presses play (or any explicit play / track change / `ended`→advance clears the flag). Benign background pauses still auto-resume on foreground return.
- **The start watchdog no longer burns through the queue.** If a track's `play()` doesn't start in the background it used to skip to the next track after 3 attempts, and since every track was blocked the same way it would eat the whole queue and stop ("4-5 songs play then it suddenly stops"). Now it only skips on a genuine media error (`audio.error`: dead proxy URL / unsupported format); a blocked-but-healthy `play()` holds the current track and resumes on foreground return or user tap.
- **Cross-window exclusion (`BroadcastChannel('ob-playback-claim')`).** When any tab / PWA window of the origin starts playback (`claimAudio`, YouTube/SC claims, preview/mix resume), it broadcasts a claim and every other client silences itself — Spotify-style, fixes the "two playlists at once" bug when both the PWA icon and a Safari tab were alive.
- **Media Session:** the deck effect must **not** clear `mediaSession` metadata/handlers while `mode === 'preview'` (it used to, leaving the iOS lock screen orphaned). Preview owns its session via **`src/lib/now-playing-session.ts`** (`applyNowPlaying` in `loadAndPlayPreviewAt` + its handler effect). That helper fills `title` (plus mix name when useful), `artist`, `album` (label) and **same-origin** artwork through `/api/og/image-proxy` (iOS drops the whole session if Beatport JPEGs arrive without CORS). As a fallback it mirrors now-playing into `document.title`, so a failed Media Session no longer shows “My tracks | Optimal Breaks” on the lock screen. It re-applies on lock (`visibilitychange`) and on in-app navigation. YouTube/SoundCloud push the same metadata when their iframe is mounted.
- **PWA manifest** (`public/manifest.json`) declares `id: "/"`, `scope: "/"` and `launch_handler.client_mode: "focus-existing"` so OS media controls / launches reuse the existing window instead of spawning another instance. The manifest is precached by `public/sw.js` — **bump `CACHE_NAME`** whenever it changes (currently `ob-v6`).
- **Install guide `/[lang]/install` (Oct 2026).** Linked from the footer ("Instalar PWA" / "Install PWA"). Step-by-step for Android (Chrome ⋮ → Install app) and iPhone (Safari ··· → Share → Add to Home Screen, "Open as Web App" on); the step "screenshots" are HTML/CSS phone mockups in the page itself (bilingual, sharp, no image assets). `InstallPwaButton` detects standalone / iOS / Android; on Chromium it offers one-tap install through the `beforeinstallprompt` event, which `ServiceWorkerRegistration` stashes on `window.__obInstallPrompt` (it fires once per load, before a client-side navigation reaches the page). No `preventDefault`: Chrome's own install hint stays as it was.
- **Link capture (opening shared links inside the installed PWA) is an OS decision — platform limitation, not ours (Sep 2026).** On **Android**, the WebAPK Chrome mints on install registers the domain, so links tapped in other apps usually open straight in the PWA (user-controllable under Settings → Apps → Optimal Breaks → "Open by default"; Instagram/WhatsApp in-app browsers may still hijack the first tap). On **iOS there is no mechanism whatsoever** (no manifest field, meta tag or URL scheme) to make a link open the home-screen web app: shared links always open in the browser; universal links are native-App-Store-apps only. **Do not burn time trying.**
- **Tapping the Now Playing card opens a different web app — iOS bug, not ours (Dec 2026).** On iPhone, with several Home Screen web apps installed, tapping the track card (lock screen, Control Center, Dynamic Island) can open **another installed PWA** instead of Optimal Breaks; the card's ⏯ / ⏭ buttons do act on our playback. Seen by the editor on his iPhone (30 Dec 2026). It does not depend on our code: there are identical third-party reports on iOS 26 (Apple Developer Forums, iPhone 14 Pro on iOS 26.7.1; `danielbchurchill/legato#440` on GitHub), one of them with a minimal PWA — a native HTML video element, no Media Session calls, no player SDK and no service worker. Cause not confirmed by Apple; the working theory is that iOS does not treat Home Screen web apps as separate apps (they run as views inside one shared host process, WebKit bug 254545) and resolves the tap to the wrong one. `launch_handler` does not help: Safari does not implement it (Chromium only), so `focus-existing` only takes effect on Android / desktop. There is no known workaround and nothing a page can set. **Do not burn time on the manifest or Media Session for this**: go back to the app from its icon or the app switcher, and re-check after each iOS update in case Apple fixes it.

### Gesture unlock on iOS (`src/lib/audio-unlock.ts`, 28 Sep 2026)

The engine (`DeckAudioProvider`) loads with a dynamic `import()` on the first Play. By the time it called `audio.play()` / `AudioContext.resume()`, hundreds of milliseconds (seconds on 4G) had passed since the tap, and iOS Safari / the PWA treated it as autoplay: `NotAllowedError` on previews (the «Tap to play» modal), a muted deck (suspended `AudioContext`) and mixes that never started.

The shared `<audio>` elements and the single `AudioContext` live at **module scope**, outside React. The gated hooks call **`primePreviewInGesture` / `primeMixInGesture` / `primeDeckInGesture` synchronously inside the click**; when the engine finishes loading it **adopts those same elements**, already unlocked. An element that has played inside a gesture can change `src` and `play()` again later without a new gesture (that is how track auto-advance works). SoundCloud mixes are iframes and do not go through `primeMixInGesture`.

**Do not** create a second `<audio>` or `AudioContext` for preview, mix or deck, and **do not** move the `play()` / `resume()` back to after the dynamic import.

### Next track in memory — lock-screen playback on Android (25 Oct 2026)

**Symptom** (several Android users, milder on iPhone): start a list, lock the phone, and after one or two songs the player "doesn't catch" the next one; unlocking the screen (sometimes pause + play) brings it back. **Cause:** while the `<audio>` is playing, Chrome holds a foreground media service and the process keeps its network. The moment the track **ends** that service is released and Android (Doze, Samsung/Xiaomi/Huawei battery savers) **freezes the network** of the Chrome process. The engine's `audio.src = next; play()` starts but waits for bytes that never arrive; the start watchdog retried three times, saw no `error`, and stayed put. The previous warm-up (a hidden `<audio muted preload="auto">`) did nothing: mobile Chrome downgrades `preload=auto` to `metadata` on cellular, and the HTTP cache doesn't serve partial 206s to the media element.

**Platform split (`blobPrefetchSupported()`, same file) — the Android fix must NOT run on iOS.** First deploy of the blob path broke the iPhone PWA ("a song ends and it never moves to the next"). On iOS, URL playback is handled by a **system process** (AVFoundation) that stays alive with the screen locked — which is why the problem was mild there — but a `blob:` has to be served by the **page**, and iOS suspends the page on lock, so the next track never started. Android is the opposite: the page stays alive and it is the network that freezes. So: iPhone / iPad (also with desktop UA) / Safari keep the pre-existing path exactly (URL `src` + the hidden muted `<audio preload="auto">` warm-up from `play().then()`, no visibility nudge); Android Chrome, Firefox, Edge and desktop Chromium use the blob path below.

**Fix (`prefetchPreviewTrack` and friends in `src/lib/audio-unlock.ts`, wired in `DeckAudioProvider`):**

- While track N plays (from its `timeupdate`, once `currentTime ≥ 1.5 s` so the current track has the network to itself at start), the **whole** track N+1 is downloaded with `fetch()` and kept as a **`Blob`**. All preview URLs are same-origin (`/api/audio-proxy`, `/api/bandcamp-preview`, `/api/audio/<slug>.mp3`, `/api/parkineo-audio/<id>` → Supabase Storage with CORS), so `fetch` can read them. Cap 64 MB; three attempts with 20 s back-off; one "next" at a time (a new next aborts/revokes the old one).
- On `ended`, `loadAndPlayPreviewAt` calls `takePrefetchedPreview(src)`: if the blob is ready, `audio.src = blob:` and `play()` needs **zero network**. If it isn't, the URL is used exactly as before. The previous blob is revoked after the switch; `stopPreviewInternal` clears everything. The chain scales to any list length (one blob playing + one "next" in memory, never more).
- **Slow network — the next track hadn't finished downloading when the current one ended:** the in-flight download is **not** aborted. The element loads by URL and, when the blob lands (`setPrefetchReadyListener`), if the track still has no bytes (`readyState < 2`, `currentTime < 0.5`, no `error`) the engine swaps `src` to the blob and plays from memory. If it already started, the blob is just kept and released by the next prefetch.
- `previewSrcEquals` (and `primePreviewInGesture`) compare through `previewSrcOrigin()` so a track playing from its `blob:` is still recognised as "the same track" (re-tap, shared-link queue extension, session restore).
- If the blob fails to decode (`error` with a `blob:` src) the engine falls back to the network URL **once** (`previewBlobRetriedRef`) before skipping the track.
- `play` / `playing` now force `mediaSession.playbackState = 'playing'`: the `pause` event fired by the `pause()` right before a src change arrived **after** the synchronous `play()` and left the lock-screen notification showing ▶ while music played (two taps needed on Android).
- On `visibilitychange → visible`, if the element claims to be playing but has `readyState < 2`, `currentTime < 0.5`, no `error` and the watchdog already fired (the socket died while the network was frozen), the engine re-assigns the same `src` and calls `play()` (the element already played inside a gesture, so it is allowed) and re-arms the watchdog — this replaces the manual pause + play.

- **SoundCloud-only tracks in the queue** (9 of ~22k featured rows, Oct 2026) play through the hidden widget iframe, which requests its stream from SoundCloud at that very moment — exactly when Android freezes the network — and cannot be pre-downloaded. On auto-advance **with the page hidden**, `advanceFromCurrentTrack` skips them so the chain stays alive; in the foreground (and on a manual ⏭) they play as before. YouTube rows (`chart_vinyl_tracks`) were never in the queue: each one has its own iframe.
- Losing audio focus to another app (WhatsApp voice note, a call) still pauses us **on purpose**, like Spotify (invariant 3bis).

**iOS — lock-screen ⏭ (25 Oct 2026, afternoon).** With the iPhone PWA locked, ⏭ on the lock screen switched the artwork and the counter started running, but nothing played until the user touched the phone (the counter is iOS extrapolating from `setPositionState` + `playbackState`, not proof of sound). The natural end of a track did move on. The difference was one call: `loadAndPlayPreviewAt` did `audio.pause()` before assigning the new `src`. On an element that has already ended that `pause()` is a no-op; on a playing one it takes WebKit's media session out of `Playing`, so the next `play()` has to go through session admission again and re-activate the `AVAudioSession` from the background — which iOS does not grant until the app is in the foreground (the `play()` stays pending: no `play` event, no audio). On iOS (`isIosDevice()`) the engine now assigns the new `src` **without pausing**: the load algorithm discards the previous player anyway and the session stays `Playing`, so `play()` takes the short path. Android/Chromium keeps the `pause()` (some ignore the src change on an internally-playing element); that pause is flagged with `previewSwitchingRef` so the `pause` listener does not mistake it for another app taking the speaker (invariant 3bis). **Verified on the editor's iPhone PWA on 25 Oct 2026 (`c46a99b5`)**: auto-advance and lock-screen ⏭ both play.

**Locked iOS path (works — do not touch).** On iPhone/iPad a track change is: network URL as `src` (never `blob:`), assigned with no `pause()` and no `load()` before it, `play()` in the same tick, next track warmed up by the hidden muted `<audio preload="auto">` from `play().then()`, no `src` re-assign on `visibilitychange`. Android fixes go behind `blobPrefetchSupported()` / `!isIosDevice()`, never in the shared path. Any change to `loadAndPlayPreviewAt`, `preloadNextPreview` or the preview `<audio>` listeners that reaches iOS needs QA **I14** (`docs/QA_REPRODUCTOR.md`) on a real iPhone. Before testing, swipe the PWA away and reopen it: a live PWA keeps the bundle it started with.

**Silence bridge between tracks (Android/Chromium only, 25 Oct 2026).** Samsung S23, Chrome tab, app in the background with the screen on (Instagram, WhatsApp): track 1 fine, during track 2 the media notification disappears, and when track 2 ends playback stops. The Google app ("G") works. When an `<audio>` reaches its end Chrome considers the media session finished, removes the notification and stops its foreground service; Android 12+ does not allow restarting a foreground service from the background, so the next track plays unprotected and Samsung freezes Chrome when it ends. `startTrackBridge` / `stopTrackBridge` (`src/lib/audio-unlock.ts`) play a second looping `<audio>` (8 s of PCM at −90 dB; not muted, Chrome ignores muted players) from 1.5 s before the end (when there is a next track) and on ⏭ while playing, and stop it on the next track's `playing`, user pause, interruption by another app, stop, or after 20 s. Gated by `blobPrefetchSupported()`: never on iOS.

**Player diagnostics (permanent since 25 Oct 2026, all devices).** Every preview-queue step is logged anonymously by `src/lib/player-diag.ts` → `sendBeacon` → `/api/player-diag` → table `player_diagnostics` (migration 096, service role only, 30-day pg_cron retention). No account, no stored IP, no cookies; random per-tab `session_id`. Disclosed in `/privacy` §7. High-frequency events (`playing`, `waiting`, `stalled`, `suspend`) are kept to one every 8 s per track. It stays: it is how a background stall on a specific phone gets diagnosed.

**Do not** use the blob path on iOS / Safari (see the platform split above), do not go back to the hidden preload `<audio>` on Android (mobile Chrome downgrades `preload=auto` to `metadata`), do not start the Android prefetch from `play().then()` (it competed with the current track's initial buffering), and do not reintroduce `pause()` before the src change on iOS.

### Range-aware audio proxy (`src/lib/audio-upstream.ts`)

`/api/audio-proxy` (Beatport samples) and `/api/bandcamp-preview` forward the upstream through **`streamAudioUpstream`**. iOS Safari requests audio in chunks (`Range: bytes=0-1`, then more) and expects **206 + `Content-Range`**. Returning a full **200** while advertising `Accept-Ranges` made playback or seek fail, and the player's `error` listener then skipped tracks in a chain. The abort timer covers **headers only** (10 s): aborting the body mid-stream cut 2–5 MB samples on 4G (`failed to pipe response`). Full responses over 20 MB are rejected (413).

### `MiniPreviewBar`

Rendered by the provider whenever `previewQueue.length > 0`. Same visual layout as the old per-page floating bar:

- **Progress bar** — seekable click/drag with `document`-level pointer listeners (no `setPointerCapture` — see [Safe navigation while audio is playing](#safe-navigation-while-audio-is-playing) below for why), red fill on a neutral track.
- **Transport** — Previous `⏮` / Play-Pause `▶ ❚❚` / Start over `↺` / Stop `■` / Next `⏭`. `↺` jumps to 0:00 and resumes if it was paused. That logs another listen (the same 4 s per-tab debounce still collapses a double tap). Pause and play does not. One seek gesture that ends a minute or more earlier than where the finger went down logs another listen too; several short nudges do not add up. The same `↺` is on the deck bar and the mix bar: there it only rewinds. It does not add a track listen (a mix still counts once per session).
- **Track info / back-to-origin** — title (Unbounded) + artist (Courier Prime). Tapping the info takes you **back to the song's source list**: if the current page contains the row (`domId`) it just scrolls to it with a yellow flash; otherwise it navigates to the track's **`originPath`** (`/charts?week=…`, `/topalltimes`, `/mi-cuenta/tracks`, the artist/label page for a Beatport Top 10 or profile New Releases, the home showcase card) with `#<domId>` and then scrolls once the row exists (retry loop, ~10 s, covers client fetches and accordions). Navigation never touches the `<audio>` — the bar persists and playback continues. Pages with collapsed/paginated content listen for the hash: `ChartView` reuses its deep-link effect (expands the right week, no autoplay without `?play=`), `BeatportTopTracks`/`ArtistFeaturedTracks` expand their accordion on `#bp-row-*` / `#nr-row-*`, and `TracksSection` grows `visibleCount` until `#mytracks-row-<key>` is mounted. The direct-scroll shortcut only applies **on the origin page itself** because some `domId`s repeat across pages (`bp-row-3` exists on every profile with a Beatport Top 10). On a session bar (MIX), the title goes to `/mixes/<slug>` and the audio keeps playing.
- **Time & counter** — `currentTime / duration` + `index / total`.
- **Save toggle (`+` / ✓)** — same `SaveTrackButton` (size `sm`) that lives on every chart / Top 10 / My Tracks row, rendered to the right of the time. Each `PreviewTrack` carries its own `save` payload (`mode: 'ref'` for tracks that have a row in `chart_*_tracks`, `mode: 'url'` for Beatport Top 10 entries that only live as JSONB) so the button operates on the same canonical group as the source row and stays in sync via the shared `useSavedChartTracks` store. That store loads the library **once** per user and paints the ✓ on click; a click made while the session is still loading is applied once when it arrives. Lets the user add or remove the song that is currently playing without having to scroll back to its row.
- **`mediaSession`** — `metadata` (title, artist, album, artwork) + `play` / `pause` / `previoustrack` / `nexttrack` handlers for hardware media keys, lock screen and Bluetooth. Shared helper: `src/lib/now-playing-session.ts`.
- **OS “Now Playing” / lock screen** — Standard `MediaMetadata` fields only (`title`, `artist`, `album`, `artwork`) plus position state. **No dedicated release-year field.** We keep those strings **clean of years**; year/date stay in the in-app UI. Artwork is served same-origin (`/api/og/image-proxy`) so iOS will actually paint the cover. While audio is playing we also set `document.title` to `Title (mix) · Artist`: that is what iOS shows if it ignores Media Session (previously the page title, e.g. “My tracks | Optimal Breaks”). Re-applied on lock and on client navigation. YouTube and SoundCloud use the same helper.
- **Mobile safe-area** — `paddingBottom: calc(env(safe-area-inset-bottom, 0px) + 10px)` so the transport buttons keep ~10 px of breathing room above the iPhone home-bar even when the system reports 0 px of inset. The page wrapper does **not** use a fixed rem: while the bar is showing it is `pb-[var(--ob-bottom-bar-h,12.5rem)]`. The shell publishes that variable from its own `offsetHeight` (safe-area already included). Two rows until `lg`, one row from 1024. See [Tablet layout](#tablet-layout-28-sep-2026).
- **PWA standalone (iOS) anchoring** — The bar is portaled to **`document.body`** (`#ob-audio-overlays`) so no wrapping element can break `position: fixed`, and its `bottom` is a dynamic value from **`useViewportBottomOffset`** that **compensates for `visualViewport` drift** after lock/unlock, orientation change or returning from Web Share (Facebook / WhatsApp / etc.). Same hook powers **`BackToTop`** so both overlays stay glued to the visible bottom edge in standalone mode.

### Safe navigation while audio is playing

The mini-player is a `position: fixed` overlay that **persists across routes** (rendered through `createPortal` into `<div id="ob-audio-overlays">` under `document.body`, with its own `DeckAudioContext.Provider`), so three whole classes of bugs used to be possible:

- **Pointer capture leaks (menu/footer becomes unclickable).** Originally the seek bar called `setPointerCapture(pointerId)` on every `pointerdown`. If a Next.js navigation (or a tab change / iOS WebView quirk) replaced the React tree before `pointerup` fired, the capture stayed live on the seek `<div>` and **all** subsequent clicks were routed to it instead of to the page — the user had to press STOP to unmount the player and recover navigation. **Fix:** the seek bar no longer calls `setPointerCapture`. On `pointerdown` it registers `pointermove`/`pointerup`/`pointercancel` listeners on `document`, scoped to the originating `pointerId`, and tears them down at the end of the gesture. A second-line cleanup runs on `visibilitychange` / `pagehide` / `blur` so any orphaned drag is aborted automatically.
- **rAF re-render storm blocking `next/link` transitions.** The progress tick used `requestAnimationFrame` with `setPreviewProgress(audio.currentTime)` ~60 fps. Because `previewProgress` is part of the memoised context value, **every consumer of `useDeckAudio` re-rendered every frame** (`TracksSection`, `ChartView`, `BeatportTopTracks`, `BackToTop`…). Under React 18 + App Router, `next/link` navigations live inside an interruptible transition: if high-priority `setState`s arrive faster than the new tree can commit, the transition restarts indefinitely and the destination page **never renders** — the symptom was *"music keeps playing, the menu doesn't respond, hitting STOP makes the page I had clicked finally appear"*. **Fix:** the preview rAF throttles its `setState` to ~120 ms (≈8 fps, plenty for a thin progress bar); the deck rAF throttles its `setProgressA/B` the same way (deck platter rotation stays at 60 fps because it only ever matters on `/`). With ~7× fewer context updates the transition scheduler isn't starved and routes commit cleanly while music keeps playing.
- **Player floating mid-screen in iOS PWA after lock/unlock or after returning from another app.** In standalone display mode the layout viewport and the visual viewport can desync (system bar height changes, screen lock, status-bar interactions, and especially **after using Web Share to Facebook/WhatsApp/etc. and coming back** to the PWA). Plain `position: fixed; bottom: 0` then renders the bar somewhere in the middle of the page with songs still visible behind it. **Fix:** `MiniPlayerShell` (and `BackToTop`) use **`useViewportBottomOffset`**, which listens to `visualViewport.resize` / `scroll`, `pageshow`, `focus`, `orientationchange` and `visibilitychange`, and re-measures at 80 / 250 / 600 ms after each wake event because iOS needs a few frames before reporting the real viewport metrics. The hook adds `innerHeight − (vv.height + vv.offsetTop)` to the `bottom`. Combined with the portal to `<body>`, the bar stays glued to the visible bottom edge in every viewport state (PWA, in-browser, after sleep/wake, after share-and-return).

Both behaviours live in `src/components/DeckAudioProvider.tsx` (function `MiniPlayerShell` for the pointer logic, the two `useEffect`s with `requestAnimationFrame` for the throttling).

### `PreviewAutoplayOverlay` (⌘K autoplay fallback)

When `loadAndPlayPreviewAt` hits **`NotAllowedError`**, the provider sets **`previewBlocked`** and renders a full-viewport modal above the page: one tappable card ("▶ TAP TO PLAY" / ES equivalent) that calls **`togglePreview()`** on first user gesture. Cover art uses **`next/image`** so Beatport URLs load via **`/_next/image`** (avoids CDN hotlink 403 from plain `<img>`). Failed loads show a **♪** placeholder. Clears when playback starts successfully or **`stopPreview`** runs. Implemented inside `DeckAudioProvider.tsx`. **Note:** shared links no longer rely on this mechanism. On `/charts` the server paints `SharedTrackLanding` in the first HTML; on artist/label profiles `BeatportTopTracks` still arms `TapToPlayOverlay`. Neither attempts `play()` on landing (product rule, Sep 2026). This provider overlay remains the fallback for the ⌘K flow.

The bar still dispatches **`OB_CHART_PLAYALL_BAR_EVENT`** (`ob-chart-playall-bar`) so that `BackToTop.tsx` can offset its scroll-to-top button while the bar is visible. `BackToTop` sits at `max(calc(var(--ob-bottom-bar-h, 0px) + 14px), …)` (the second term is `6.75rem` plus safe-area, or `7rem` when that play-all event is on), so the arrow tracks the real bar height.

### `MiniDeckBar` (home deck / mix)

The home deck has its own sticky mini-bar inside `DeckAudioProvider` (different UI: waveform, crossfader, mix info). The same mutual-exclusion logic is shared.

### Key files

| File | Role |
|------|------|
| `src/components/LazyDeckAudioProvider.tsx` | **`AudioEngineGate`**, dynamic `import()` of `DeckAudioProvider`, `useAudioEngineGate()`, session resume via `ob_audio_active`. Keeps a **stable shell** around `{children}` (no remount when the engine loads) and **portals** the player overlays to `<div id="ob-audio-overlays">` under `document.body` so `position: fixed` always anchors to the viewport. |
| `src/components/deck-audio-context.ts` | Shared `DeckAudioContext` instance so the lazy provider and the engine module can publish/consume the same value without import cycles. |
| `src/components/PendingActionRunner.tsx` | Executes the first queued play action after the provider mounts. |
| `src/hooks/useGatedDeckAudio.ts` | **`usePreviewAudioGated`**, **`useMixAudioGated`** for pages that must work before the engine loads. |
| `src/lib/audio-engine-pending.ts` | Types for pending actions + **`AUDIO_SESSION_KEY`**. |
| `src/components/DeckAudioProvider.tsx` | Context + `<audio>` for `preview`, `playPreviewQueue`/`togglePreview`/`stopPreview`, **`usePreviewAudio`** / **`usePreviewAudioMaybe`**, `MiniPreviewBar` (with the in-bar save toggle, the iOS safe-area + 10 px padding, the **`visualViewport` bottom compensation** for PWA standalone, and the `document`-level seek-drag handlers from [Safe navigation while audio is playing](#safe-navigation-while-audio-is-playing)), `MiniDeckBar`, `claimAudio`, `AudioClaimSource`, `OB_CHART_PLAYALL_BAR_EVENT`. Supports an **`engineOnly`** mode that renders nothing and reports its context value + overlays via `onBind` so `LazyDeckAudioProvider` can keep a stable shell around the page. The two `requestAnimationFrame` ticks (preview progress + deck progress) flush React state at most every ~120 ms so high-frequency context updates don't starve `next/link` transitions. Also exports the **`PreviewSaveData`** discriminated union (`mode: 'ref'` / `mode: 'url'`) consumed by every queue producer below. |
| `src/components/DjDeck.tsx` | Home deck UI; **`useDjDeckControl`** gates play until `requestLoad`. |
| `src/components/ChartView.tsx` | Weekly chart (`WeekAccordion`, `ChartTrackRow`, `FeaturedPickRow`). Builds `PreviewTrack[]` bundles (with `relatedRefs` from `canonicalGroups` baked into each `save`) and calls `playPreviewQueue`. No local audio. |
| `src/components/BeatportTopTracks.tsx` | Top 10 accordion. Builds `PreviewTrack[]` (URL-mode `save` with `externalUrl` + snapshot) and calls `playPreviewQueue`. No local audio. |
| `src/components/CommunityMonthlyTop.tsx` | All-time community top on `/[lang]/topalltimes` (`/top100` redirects here). Artist board: 10 visible, load more to 50, weekly **NUEVO** / ▲ / ▼. Builds `PreviewTrack[]` with mixed-mode `save` (URL for `beatport_top` primaries, ref for the rest) and calls `playPreviewQueue`. |
| `src/components/user/TracksSection.tsx` | My Tracks page (own/shared). Play-all + shuffle for the audio subset; YouTube embeds for vinyls rendered inline. `toPreviewTrack` mirrors the per-row save logic (URL mode for shared `beatport_top`, ref mode with `relatedRefs` on the owner's list). |
| `src/components/BackToTop.tsx` | Listens for `OB_CHART_PLAYALL_BAR_EVENT` to offset the scroll button (matches the new player height: `safe-area + 10 px`). Uses **`useViewportBottomOffset`** so on iOS PWA standalone the button stays anchored to the visible bottom edge after lock/unlock, orientation change, or returning from Web Share. |
| `src/hooks/useViewportBottomOffset.ts` | Shared hook for the iOS PWA viewport drift fix. Listens to `visualViewport.resize/scroll`, `pageshow`, `focus`, `orientationchange`, `visibilitychange` and re-measures at 80/250/600/1200 ms after each wake event. Ignores transient overlay measurements (hidden page or drift > 40% of viewport height) and self-heals by polling while offset > 0, so the bar recovers even when iOS fires no event after closing the share sheet. |
| `src/lib/youtube-play-coordinator.ts` | Singleton "one audible source" coordinator between the global player and third-party embeds (YouTube + SoundCloud visual). Handles the request→mount race, exposes `getActiveYouTubePlayId()` for the preview keepers, and broadcasts playback claims across tabs / PWA windows via `BroadcastChannel('ob-playback-claim')`. |
| `src/components/SoundCloudVisualEmbed.tsx` | SoundCloud visual iframe + **`useSoundCloudExclusivePlayback`** (Widget API `PLAY` → claim slot / register `pause()` stopper). Used by `/mixes` cards (`LazySoundCloudEmbed`) and dashboard saved-mix cards. |
| `src/app/api/audio-proxy/route.ts` | Server-side proxy for `geo-samples.beatport.com` / `geo-media.beatport.com` (prevents hotlink blocks) |
| `src/lib/audio-upstream.ts` | `streamAudioUpstream`: shared upstream fetch + Range passthrough for `/api/audio-proxy` and `/api/bandcamp-preview`. Timeout covers **headers only** (an `AbortSignal.timeout` on the whole request cut samples mid-stream on 4G — the "cuts when the list loads" bug, 28 Sep 2026). |
| `src/lib/audio-unlock.ts` | Module-level shared `<audio>` elements + `AudioContext`, primed **synchronously inside the click** (`primePreviewInGesture`, deck/mix equivalents) so the lazily-imported engine never hits iOS autoplay rules; the engine adopts them on load. |
| `src/lib/shared-track-landing.ts` · `src/components/SharedTrackLanding.tsx` · `src/lib/shared-track-bus.ts` | Server-resolved shared-track modal on `/charts` (rendered outside the charts `<Suspense>`), its tap-to-play UI, and the tiny bus where `ChartView` registers each section's `PlayAllBundle` so the landing can grow the queue via `extendPreviewQueue` without cutting the audio. |

---

## Hosted full tracks (artist exclusives)

A track handed over so the site can play it **in full** is one of two deals. Both play from start to finish. One does not become the other unless Narciso says so.

| | Streaming | Download |
|---|---|---|
| Deal | Heard in full. The file is not downloadable. | Heard in full, and the file can be downloaded. |
| Who | Kritycal System, Kaos Beat, BrainBass, Lady Waks and Orebeat. | Today only Woter, *Gone Gone Gone*. |
| On the lists | Yellow row, red banner, ▶ PLAY FULL. No download. | The same row, plus **DOWNLOAD** right after play. That button opens the article. |
| File | 192 kbps MP3. The WAV stays stored and is not published. | The same MP3. In the article, after an account and two screenshots, also the original WAV. |

These are New Releases picks with `chart_featured_tracks.full_audio_url` filled in (migration `078`; the column is **optional** in `ChartFeaturedTrack` / `SavedChartTrackSnapshot`). Operational detail: `.cursor/rules/audio-completo-exclusivas.mdc`.

Cases (Kritycal System, Kaos Beat, BrainBass, Lady Waks and Orebeat; the 17 Oct 2026 batch attaches each master to the Beatport release week):

| Track | Week | MP3 | What happened |
|---|---|---|---|
| *Show Me* | 2 Mar | `kaos-beat-show-me.mp3` | Kaos Beat. 4:02 master. Beatport `/track/show-me/23725284`. |
| *Make Way* | 13 Apr | `brainbass-make-way.mp3` | BrainBass. 4:03 master. Drum & Bass; Beatport lists it at 87 BPM. `/track/make-way/24134800`. |
| *Adrenaline Spoken* | 11 May | `kaos-beat-adrenaline-spoken.mp3` | Kaos Beat. 4:23 master. Already on Beatport (`/track/adrenaline-spoken/26832848`). |
| *Quimic Due* | 8 Jun | `kritycal-system-quimic-due.mp3` | Kritycal System. 4:23 master. Already listed (`/track/quimic-due/26886111`). |
| *She Go* | 20 Jul | `kritycal-system-kaos-beat-she-go.mp3` | Kritycal System and Kaos Beat. 4:23 master. Already listed (`/track/she-go/28568720`). |
| *Lost In Desire* | 3 Aug | `kritycal-system-lost-in-desire.mp3` | Kritycal System. 4:52 master. Already listed (`/track/lost-in-desire/28568728`). |
| *Updating* | 17 Aug | `brainbass-updating.mp3` | BrainBass. 4:29 master. Drum & Bass; Beatport lists it at 88 BPM. `/track/updating/28597008`. |
| *Control* | 31 Aug | `kritycal-system-brainbass-control.mp3` | Kritycal System and BrainBass. 4:09 master. Already listed (`/track/control/30177482`). |
| *Take My Home* | 14 Sep | `kritycal-system-take-my-home.mp3` | First exclusive. |
| *Bandido & Maleante* | 28 Sep | `kritycal-system-bandido-maleante.mp3` | The first file was a 1:25 demo. The master is 3:58 (same length as Spotify and Beatport `/track/bandido-maleante/29540534`). The same MP3 was replaced; the public URL did not change. |
| *Caught Up* | 12 Oct | `kritycal-system-caught-up.mp3` | 4:23 master. Already on Beatport (`/track/caught-up/29550498`); full audio was attached to that same row. |
| *Back To Minimal* | 12 Oct | `lady-waks-orebeat-back-to-minimal.mp3` | Lady Waks and Orebeat. 3:56 master. Already listed (`/track/back-to-minimal/30678915`); full audio was attached to that same row. |
| *Gone Gone Gone (WoTeR Breaks Mix)* | 2 Nov | `woter-gone-gone-gone.mp3` | **Download.** Woter. 5:02 master. The site plays the MP3; the original WAV is downloaded from the article. Not on Beatport: its own row on the 2 Nov week (`platform: hosted`, released 4 Nov). No store button and no Spotify search. |
| *Mantra* | 21 Dec | `brainbass-mantra.mp3` | BrainBass. 4:23 master. Already on Beatport (`/track/mantra/30274142`); full audio was attached to that same row. Streaming, no download. |

- **Storage:** the MP3 (192 kbps, converted from the artist's WAV with ffmpeg) lives in **`private/music/`** and is the only file from that folder that is committed — *not* `public/`, so it can't be downloaded by direct URL. The WAV and cover stay in the same `private/music/` and are gitignored (`private/music/*` except `*.mp3`): they never reach GitHub or Vercel. Public artwork goes to the Supabase `media` bucket as WebP. If the real master arrives later, re-encode **over the same file** and push: until that deploy, the site still serves the previous bytes.
- **Delivery:** **`/api/audio/[file]`** — requests coming from our own pages (Sec-Fetch-Site / Referer check) get a 302 to a **signed URL** (HMAC-SHA256, 6 h expiry, secret `AUDIO_STREAM_SECRET` → fallback `SUPABASE_SERVICE_ROLE_KEY`) which streams the file with **Range** support. Address-bar hits, hotlinks and shared signed links → 403 / expire on their own. `next.config.js` traces only `private/music/*.mp3` (`outputFileTracingIncludes`) so a WAV sitting in that folder is not bundled. This is a SoundCloud/Bandcamp-level barrier, **not DRM** — a technical user can still capture the stream.
- **UI (`ChartView.tsx`):** the row gets a soft yellow background (`bg-[#f7e733]/30` — Tailwind 3 can't apply opacity modifiers to `var(…)`), a full-width red top banner ("EXCLUSIVE FULL TRACK — LISTEN IN FULL, FREE") and a red **▶ PLAY FULL** button. `buildFeaturedBundle` prefers `full_audio_url` over `sample_url`; My Tracks (`/api/public/user-tracks` + `TracksSection`) propagates and plays it too.
- **DJ mixes and session videos do not use this path.** An hour of video does not fit in Git or in the lambda, and this route only accepts `.mp3`. If someone sends a session, upload it to an unlisted YouTube video and embed it on `/mixes`. An audio-only mix (one hour at 192 kbps ≈ 80 MB) does not belong in `private/music` either: a few of them would exhaust the function size limit.
- **Workflow for the next exclusive:** see `.cursor/rules/audio-completo-exclusivas.mdc` (step-by-step recipe: ffmpeg → `private/music/` → pick JSON with `full_audio_url: "/api/audio/<slug>.mp3"` → `chart-featured-upsert`).
- **Download (only *Gone Gone Gone*, 4 Nov 2026).** The other exclusives stream and are not downloadable. This one is, because Woter allowed it, and the button lives in the article [`/blog/woter-regala-gone-gone-gone`](https://www.optimalbreaks.com/en/blog/woter-regala-gone-gone-gone). On charts, the artist page, the Top 100, My Tracks and the articles the exclusive row is the same: yellow ground, red banner and ▶ PLAY FULL. DOWNLOAD sits right after play and opens that article. The row does not serve the file. It needs an account and two Instagram screenshots (@optimal.breaks and @woter_dj). On send, vision reads them and approves when both say Following; anything unclear stays in `/administrator/regalos`. @optimalbreaks without the dot is a different account and does not count. Once the request is approved, the article offers the MP3 (the one that plays on the site) and the WAV (the master). The MP3 is served with that session's cookie. The WAV is not in Git or in the lambda: it lives in the private `gift-masters` bucket and the same cookie stitches it and sends it. The screenshots are not public. **R** and **F** for this track (the row and the article) are not the exclusive reel: *Gone Gone Gone* plays, 46 s, and the video says it is complete, that it downloads, the two follows, and the rest of what people save most. Each scene is centered and the sleeve is cropped square.

---

## Editorial vetoes (entities **not** to create)

A short, hard-coded list of names that look like a label or artist on Beatport / Bandcamp but **must not** become a profile on Optimal Breaks:

| Name | Why | What to do |
|------|-----|------------|
| **DistroKid** (Beatport label id `66449`) | Mass-market **distributor / aggregator**, not a curated breakbeat label. Showing it as a label dilutes the catalog and its "top tracks" are random genres. | Leave the string `"DistroKid"` on individual chart picks (it appears in many JSON picks because Beatport reports it as the label of self-published tracks) but **do not** run `db:label`, `db:label:agent` or any UPSERT that would create a row in `labels` for it. The chart UI shows the text; the Beatport button still links to the track; no `/labels/distrokid` profile is generated. |
| **TuneCore** (and similar aggregators: CD Baby, Amuse, RouteNote, UnitedMasters, Artistfy, Create Music Group when used as the Beatport “label”) | Same role as DistroKid: digital distribution / self-publishing pipes, not scene imprints. | Keep the string on chart rows if Beatport reports it; **never** create `labels` rows or `/labels/…` profiles. |
| **Major / generic majors** when they only appear as Beatport metadata (e.g. Polydor, Columbia (Sony), OWSLA/Atlantic, Atlantic Records UK, Major Recordings/Warner) | Not breakbeat-scene imprint targets for Optimal Breaks catalog growth. | Do **not** bootstrap them from chart frequency. Add a major only after explicit editorial confirmation. |
| **Vazteria X** (slug `vazteria-x`, Beatport artist id `227121`) | Asked (Aug 2026) **not to be part of the site**. Profile deleted. | Keep the **name on tracks**, event line-ups and label credits. **Never** recreate `/artists/vazteria-x`, a bio, a portrait or a bootstrap ficha. Rule: `.cursor/rules/artistas-opt-out-perfil.mdc`. |

Add to this table only after explicit user confirmation. The aim is to keep a small, discoverable list rather than a separate document.

---

## Discovering artists & labels from charts

Editorial growth of the catalogue from **published** historical **`chart_tracks`** rows (40 Breaks; no longer listed) plus **New Releases** (`chart_featured_tracks`). YouTube archive rows are **out of scope** for these thresholds.

### Artists — threshold **≥ 3** appearances

1. Count artist **credits** across all published editions (union of those historical rows + New Releases). One credit = one row where the name appears in `artists[]`. **Remixers belong in `artists[]`** (Beatport `remixers[]` + parsed `mix_name`); after the Aug 2026 backfill a remixer-only pick still counts toward the ≥ 3 threshold.
2. Match against `data/artists/` (name / stripped name / slug; aliases in `CHART_NAME_TO_SLUG` inside `sync-chart-artists.mjs` / `enrich-chart-artists-agent.mjs`). **Skip** [profile opt-outs](./docs/USER_ENGAGEMENT.md#artist-profile-opt-outs-no-artists-ficha) (today: **Vazteria X** — tracks yes, `/artists` ficha no).
3. Candidates with **≥ 3** appearances and **no** local JSON → create with the agent:
   ```bash
   # SSL inspection (Acttax): see TLS notes below; Node < 22.15 needs OB_NO_SYSTEM_CA=1
   npm run db:chart:artists:agent -- --bootstrap-min-freq=3 --bootstrap-only --dry-run
   npm run db:chart:artists:agent -- --bootstrap-min-freq=3 --bootstrap-only
   ```
4. Optional after bios: portraits via `npm run db:artist:photo -- <slug>` (or a slug loop). Serp/Instagram failures are OK — leave `image_url` null.
5. Starter sync of *all* missing names (no frequency filter): `npm run db:chart:artists -- --all-published` then enrich starters with `db:chart:artists:agent` (without `--bootstrap-only`). Prefer the **≥ 3 bootstrap** for discovery batches.

### Labels — threshold **≥ 10** appearances (real imprints only)

1. Count the `label` string on the same chart tables (published editions only).
2. Match against `data/labels/` (name / slug; soft-match stripping trailing `Records` / `Recordings` / `Music`).
3. **Exclude** DistroKid, TuneCore and the veto list above before ranking.
4. Current editorial bar: only create profiles for missing labels with **≥ 10** appearances. Below that (5–9, 3–4, 1–2) stay parked until the threshold is lowered explicitly.
5. There is **no** automated `chart-labels` bootstrap yet — create with the label agent per slug:
   ```bash
   node scripts/guia-base-datos.mjs run label-agent -- <slug> "Label Name" --save-json
   # optional logo:
   node scripts/guia-base-datos.mjs run label-photo -- <slug>
   ```
6. Cursor rule (agent invariant): `.cursor/rules/charts-catalog-discovery.mdc`.

---

## Database Schema

Supabase tables are reflected in `src/types/database.ts`. Highlights:

- **artists** — `slug`, name / `name_display`, `real_name`, bio (EN/ES), category, styles, era, `image_url`, essential tracks, recommended mixes, related artists, `labels_founded`, `key_releases` (JSON), website, socials, featured flag, sort order — see `006_artist_extended_fields.sql` and `data/artists/deekline.json`. Optional **Beatport** fields (migration **`046_beatport_top_tracks.sql`**): `beatport_id`, `beatport_url`, `beatport_top_tracks` (JSONB, top-selling tracks + preview URLs, **each with `release_date YYYY-MM-DD`** when scrapeable), `beatport_top_tracks_updated_at`. The public artist page shows an accordion **only when** `beatport_top_tracks` is non-empty.
- **labels** — name, country, founded year, description (EN/ES), `image_url`, key artists/releases; optional **`organization_id`** → `organizations.id` (migration `010`). Same optional Beatport columns as artists (`046`).
- **events** — name, type, dates, location, lineup, description (EN/ES), `image_url`, stages/schedule (JSON), tags, tickets, socials, coords; optional **`promoter_organization_id`** → `organizations.id` (migration `010`). **`country` is a canonical English name** (`Spain`, `United Kingdom`, `United States`…): `normalizeEventCountry` (`src/lib/event-country.ts`) runs on write (admin chat, which used to default to `ES`, and the admin forms) and on the `/events` country filter. Unknown values pass through trimmed. Normalised in production 28 Sep 2026 (11 spellings → 5 countries; `location` suffixes `, ES` / `, UK` / `, US` rewritten the same way). Events are created via admin UI, Cursor, or the **admin conversational agent** (💬 widget / `/[lang]/administrator/chat` — screenshot/text → tools → **Confirm** → UPSERT; flyer day/month without year → next future date; enrich + official poster by **vision/OCR**). Enrich: `npm run db:events:enrich -- <slug> [--with-poster]`. Poster: `npm run db:events:poster -- <slug>` (OCR by default). Docs: [`docs/ADMIN_CHAT_CAPTURA.md`](docs/ADMIN_CHAT_CAPTURA.md); enricher prompt: [`scripts/prompts/evento-enriquecer-system.txt`](scripts/prompts/evento-enriquecer-system.txt)
- **organizations** — `slug`, name, roles (`label`, `promoter`, …), descriptions (EN/ES), `website`, `socials` (JSON), optional `base_city` / `founded_year`; Raveart seed + FK wiring in `010_raveart_organizations.sql`; extra gallery-titled events in `011_raveart_gallery_events.sql`
- **blog_posts** — title, content, excerpt (EN/ES), category, tags, author, `image_url`, published flag, `view_count` (lecturas de la ficha; `077_blog_post_view_count.sql`)
- **scenes** — name (EN/ES), country, region, key artists/labels/venues, era, `image_url`
- **mixes** — title, artist, type, year, duration, embed URL, platform, `image_url`
- **history_entries** — title, content (EN/ES), section, year range, sort order
- **profiles**, **favorite_artists**, **favorite_labels**, and related user tables — see `003_user_system.sql` and follow-up migrations; **`056_community_top_and_soulmates.sql`** adds **`is_tracks_public`** on **`profiles`** for Soulmates / Community Top opt-out
- **breakbeat_profiles** — one DNA-analysis row per user (`user_id` UNIQUE → `profiles`). Stats JSONB + bilingual analysis/archetype. **Private:** RLS owner-only (`064_breakbeat_profiles_rls.sql`). Written by `POST /api/breakbeat-profile` and `useBreakbeatProfile()` with the **user JWT** (not `service_role`). Detail: [`docs/USER_ENGAGEMENT.md`](docs/USER_ENGAGEMENT.md#breakbeat-dna-breakbeat_profiles)
- **artist_claims**, **booking_requests**, **booking_sender_bans** — *Verified artists + booking requests* (`068_artist_claims_bookings.sql`, contact fields in `069_artist_claims_contact.sql`). A user claims an artist identity (not editorial control), providing a **contact phone** (required) and optional email for verification; once approved (`artists.claimed_by`) they can toggle `accepts_bookings` and receive structured **booking requests** from other logged-in users. Per-role RLS; admin uses `service_role`. `booking_sender_bans` is service-role-only (a `profiles` column would let a user self-unban via the existing update-own-profile policy). New requests email the claimed account (`src/lib/transactional-mail.ts`, SMTP OVH; needs `SMTP_*` on Vercel). Approving a claim sends a **verified-profile** mail (bookings stay closed until the artist toggles Open). Spec: [`docs/GUIA_IMPLEMENTACION_BOOKINGS.md`](docs/GUIA_IMPLEMENTACION_BOOKINGS.md)

---

## SQL migrations (reference)

Files under `supabase/migrations/` (apply in lexical order). **Many migrations exist beyond the table below** (012+ charts, mixes, OG URLs, scenes, engagement, content batches, etc.): open the folder or run `ls supabase/migrations` for the full list.

| File | Purpose |
|------|---------|
| `001_initial_schema.sql` | Core content tables |
| `002_seed_data.sql` | Seed data |
| `003_user_system.sql` | Profiles, favorites, attendance, ratings, etc. |
| `004_public_fan_counts.sql` | Fan counters |
| `004_slug_and_function_hardening.sql` | Slug / function hardening |
| `005_storage_media.sql` | Storage bucket `media` + public read policy |
| `006_artist_extended_fields.sql` | `artists`: `real_name`, `labels_founded`, `key_releases` |
| `007_admin_role.sql` | Admin role flag on profiles |
| `008_home_featured_artists.sql` | Home / featured artist wiring |
| `009_artists_from_artist_eras_timeline.sql` | Large INSERT set from era map (regenerable via `db:timeline:sql`) |
| `010_raveart_organizations.sql` | Table **`organizations`**, FKs on **`labels.organization_id`** and **`events.promoter_organization_id`**, RLS read policy; seed **Raveart**, **Raveart Records**, first **Summer/Winter** (+ **Summer 2026** placeholder) |
| `011_raveart_gallery_events.sql` | More **Raveart** events to match [galería oficial](https://www.raveart.es/galeria/) (**Winter 2019**, **Winter 2022**, **Retro Halloween** 2022–2025); SQL comment for filling **`image_url`** after Storage upload |
| `046_beatport_top_tracks.sql` | **`artists`** and **`labels`**: `beatport_id`, `beatport_url`, `beatport_top_tracks` (JSONB, default `[]`), `beatport_top_tracks_updated_at` — powers the **Beatport Top 10** accordion on profile pages |
| `056_community_top_and_soulmates.sql` | **`profiles.is_tracks_public`** (default `TRUE`; when `FALSE`, user excluded from **Soulmates** + **Community Top** aggregates); **`idx_sct_created`** on **`saved_chart_tracks.created_at`** |
| `057_chart_featured_tracks_release_date.sql` | **`chart_featured_tracks.release_date DATE`** + index. Stores **full publish day** (YYYY-MM-DD) from Beatport / Bandcamp alongside `release_year`; rendered everywhere via `formatTrackReleaseDisplay` (see below) |
| `062_admin_chat_threads.sql` | **Admin conversational agent:** `admin_chat_threads` + `admin_chat_messages` (history, `pending_ops`, tool traces). Docs: [`docs/ADMIN_CHAT_CAPTURA.md`](docs/ADMIN_CHAT_CAPTURA.md) |
| `064_breakbeat_profiles_rls.sql` | **`breakbeat_profiles`:** `CREATE TABLE IF NOT EXISTS` (one row per user) + **ENABLE RLS** + owner-only SELECT/INSERT/UPDATE/DELETE (`TO authenticated`, `(SELECT auth.uid()) = user_id`) + `REVOKE ALL` from **`anon`**. Fixes the PostgREST lint “RLS disabled on exposed table”. DNA is **private** (dashboard only). See [`docs/USER_ENGAGEMENT.md`](docs/USER_ENGAGEMENT.md#breakbeat-dna-breakbeat_profiles). |
| `068_artist_claims_bookings.sql` | **Verified artists + booking requests:** tables **`artist_claims`** (verification queue), **`booking_requests`** (structured requests with lifecycle) and **`booking_sender_bans`** (service-role-only moderation) + columns **`artists.claimed_by`** / **`artists.accepts_bookings`**. Anti-abuse unique indexes (one pending claim per user, one approved claim per artist, one live request per sender+artist) and per-role RLS. `claimed_by` never reaches public surfaces; the booking button is gated by `accepts_bookings`. Spec: [`docs/GUIA_IMPLEMENTACION_BOOKINGS.md`](docs/GUIA_IMPLEMENTACION_BOOKINGS.md). |
| `069_artist_claims_contact.sql` | **Claim contact details:** adds **`artist_claims.contact_phone`** (required by the API) and **`artist_claims.contact_email`** (optional) so admins can verify identity by phone. Shown in `/administrator/claims` (tap-to-call). |
| `070_editorial_artist_marks.sql` | **Editorial artist mark (phase 2):** table **`editorial_artist_marks`** (`user_id` + normalized credit name). Service-role only. Those saves stay in My Tracks; they do **not** credit that artist name on `/topalltimes` artists and do **not** raise that song on the public track chart (6 Oct 2026; same for an approved claim and a family mark). An approved claim (`claimed_by`) applies the same skip and unlocks bookings. Admin: `/administrator/users/[id]`. |
| `071_editorial_label_marks.sql` | **Editorial label mark:** table **`editorial_label_marks`** (`user_id` + normalized label name as on tracks). Service-role only. Saves of that label by that account still count on the track Top 100 / My Tracks; they do **not** credit **anyone** on `/topalltimes` artists. Not an ownership claim. Admin: `/administrator/users/[id]` → Marcar sello. |
| `082_growth_indexes.sql` | Indexes for lists that grow without a cap: featured `release_year` / `release_date`, vinyl `year`, published editions by week, `events.date_start`, `mixes (year, created_at)`, `saved_chart_tracks (user_id, created_at)`. Idempotent. Applied 28 Sep 2026. |
| `092_parkineo_sessions.sql` | **Parkineo:** `parkineo_sessions`. Public read of `published` rows only. One pending row per user. Live `source_key` unique. Writes via service role. |
| `094_parkineo_tracks.sql` | **Parkineo tracks:** `parkineo_tracks` + `parkineo_track_votes` + private bucket `parkineo-tracks` (25 MB, MP3). Public read of published rows only, without `user_id` or `storage_path`. One pending track per user. Votes are owner-only and do not feed the Top 100. |
| `119_parkineo_tracks_wav.sql` | **Parkineo contest originals:** bucket `parkineo-tracks` accepts MP3, WAV and M4A up to 250 MB. The API still caps MP3 at 25 MB and M4A at 50 MB. Files are stored as uploaded. |
| `120_parkineo_contest_mail.sql` | **Parkineo contest mail:** `mail_dispatches.kind` accepts `parkineo_contest` when a track enters a phase. |
| `095_parkineo_phone_mail.sql` | **Parkineo phone + publish mail:** `parkineo_sessions.contact_phone` (nullable; anon/authenticated cannot select it or `user_id`). `mail_dispatches.kind` also allows `parkineo_published`. |
| `107_parkineo_play_events.sql` | **Parkineo listens:** `parkineo_play_events`. Service role only. One public play per browser tab (session or track). Admin queue at `/administrator/parkineo`. Not shown on `/parkineo`. |
| `112_parkineo_contest_phases.sql` | **Parkineo contest phases:** `contest_phase` on tracks, public `parkineo_contest_state`, service-role `parkineo_contest_advances`. Phases 20→10→5→2. Vote counts on `/parkineo/concurso`. |
| `113_parkineo_no_self_vote.sql` | **Parkineo contest:** nobody votes for their own track. |
| `114_parkineo_contest_final.sql` | **Parkineo contest:** phase 5 final, first and second. |
| `115_parkineo_contest_jury.sql` | **Parkineo contest jury:** `parkineo_contest_jury` seats for Optimal Breaks, Godino, Samay Records and Frequency Fusion. |
| `116_parkineo_star_ratings.sql` | **Parkineo contest stars:** `parkineo_track_votes.rating` from 0.5 to 5 in half-star steps. Public column is the average; jury ratings add in full. |
| `117_parkineo_jury_dkr_janb.sql` | **Parkineo contest jury:** two more seats, Jan-B (bound to the account that claimed `/artists/jan-b`) and Dirty Kitchen Rave (unbound). Phase 4 now leaves 3. |
| `126_parkineo_track_listens.sql` · `127_parkineo_votes_need_listen.sql` | **Parkineo contest, listen before rating (22 Dec 2026):** `parkineo_track_listens` keeps the seconds an account has listened to each track on the site (service role only; `parkineo_add_listen` clamps them against the clock). Setting or changing a rating needs 30 seconds, jury included; removing one does not. The ratings API answers `403 listen_required` and a trigger on `parkineo_track_votes` enforces it. Ratings given before the rule stay and still count. |
| `122_parkineo_contestants_no_vote.sql` | **Parkineo contest:** an account with a published contest track does not vote, and its saved ratings do not count. Jury seats still vote. Ratings are kept, not deleted. |

---

## Track release dates (full day vs year)

All track-listing surfaces (New Releases, Archive Picks, Beatport Top 10 on artist/label profiles, **My Tracks** own + public, Community Top, Soulmates recommendations, admin Tracks dashboard, ⌘K search) display the **full publish date** in `YYYY-MM-DD` when available, falling back to the year only when the day is unknown.

- **Storage:** `chart_tracks.release_date`, `chart_featured_tracks.release_date` (migration **`057`**), and per-track `release_date` inside the JSONB columns `artists.beatport_top_tracks` / `labels.beatport_top_tracks`. `chart_vinyl_tracks` keeps year only (vinyls rarely have a sourceable day). `saved_chart_tracks.snapshot` carries the field for `beatport_top` rows so My Tracks renders the day even after the source row is gone.
- **Helpers (`src/lib/share-track.ts`):**
  - `formatTrackReleaseDisplay(release_date, release_year)` — returns `YYYY-MM-DD` if valid, else the year as string, else `null`. Use this **everywhere** a song row prints its date.
  - `effectiveReleaseYear(release_date, release_year)` — extracts the year for filters / sorting fallbacks.
  - `releaseSortTimestampMs(release_date, release_year)` — UTC ms for "newest first" ordering on `My Tracks → release` (day precision when present, Jan 1 of the year otherwise).
  - `isBeatportArtworkUrl(url)` — kept around even though the live site uses Vercel's image optimizer (Pro plan); occasionally useful when wanting to bypass the proxy for small thumbnails.
- **Scraping:**
  - Beatport: `__NEXT_DATA__` → `publish_date` / `new_release_date`.
  - Bandcamp: `data-tralbum` → `album_release_date` / `release_date`.
  - Used by `chart-featured-upsert.mjs` (flag **`--enrich-release-dates`** + optional `--write-json` to persist), `chart-40-breaks.mjs`, `beatport-top-tracks.mjs` and `backfill-new-releases-from-40breaks.mjs`.
- **Backfill of saved snapshots:** `scripts/saved-tracks-backfill.mjs` includes `release_date` in its **additive merge** — for every existing `saved_chart_tracks.snapshot` it fills `release_date` (and other missing fields) without overwriting user-visible data. Flag **`--scrape-beatport`** falls back to scraping Beatport directly for `beatport_top` saves whose snapshot has no date and whose source artist/label JSONB no longer carries the track.
- **CSS rule:** in every component the date span uses `whitespace-nowrap` (so `2026-04-27` does not break across `2026-` / `04-27`) inside an info paragraph that uses `break-words`. Removing `sm:truncate` was deliberate — title + label + date now wrap to a second line on narrow profile / sidebar columns instead of clipping.

---

## How songs enter the catalogue

Two doors. Nothing else enters the public catalogue.

1. **Profile Top 10.** Refreshing an artist or a label stores Beatport’s sales Top 10 (`artists.beatport_top_tracks` / `labels.beatport_top_tracks`). It is visible only on that profile. A “+” lands in My Tracks as `beatport_top`: the save stores the URL and a snapshot. It does not create a chart row.
2. **Links the team passes in.** Beatport or Bandcamp go to `chart_featured_tracks`. A Beatport link pasted in the editorial chat is not opened then: if the track is already in, the chat says so; if it is new, it waits for the 12:05 pass (below). A YouTube or SoundCloud link of a **song** is checked against the catalogue and the day’s release queue (`chart_import_queue`) first. A row still pending the editor’s validation gets «No te preocupes, que este tema ya está» and is not filed by the collaborator. Otherwise it is searched on Beatport. If the store has it, that listing is the row. YouTube (`chart_vinyl_tracks`) or SoundCloud (`platform: soundcloud`) is used only when Beatport does not have it. A DJ set still goes to `/mixes`.

The release date decides where `/charts` shows the song. The day the link was pasted does not.

- Store release **on or after 1 January 2026**: **New Releases**, on the ISO Monday of the release week.
- **Advance:** if Beatport already lists the track with a future date, it stays in that week before it is out. The row gets a yellow background and an «ADVANCE — OUT ON …» banner (same on the artist profile). That row has no Spotify or TIDAL button: Beatport only. The highlight drops off on the release day and the streaming buttons come back. The **CURRENT** badge is the week that contains today, not the furthest one. Those rows are kept.
- Store release **before 2026**: **Archive Picks**, one group per release year, same `chart_featured_tracks` table.
- YouTube with no store listing: **always** Archive Picks, grouped by the track’s year, including 2026. It does not enter the weekly list. The editorial chat reads the link via oEmbed (title, artist from a « - Topic» channel, mix name in parentheses) and stages it as vinyl; it does not ask for the name. A DJ set (set, essential mix, b2b, podcast) stays a mix.
- **Before 2012**, a YouTube link the team passes goes to the vinyl archive even when Beatport has the cut, so the full track plays. If the same mix was already a store row, that store row is removed and the year shows the song once. From 2012 on, the store listing wins. Case: Plump DJs — *Shifting Gears (Stanton Warriors Remix)*, 2008, kept the FLR092 YouTube.
- SoundCloud **single** (only when Beatport does not have it): same week rule as a store release (`platform: "soundcloud"`). `link_url` is the human permalink. If the track is private (`/s-TOKEN`), `sample_url` is the API URL from oEmbed (`https://api.soundcloud.com/tracks/<id>?secret_token=s-…`); the permalink 404s inside the widget. ▶ uses the same bottom **`MiniPreviewBar`** as Beatport (`PreviewTrack.soundCloudUrl`, hidden `SoundCloudWidget`). Do not open the «Tap to play» modal: the row click is already the gesture. CSP in `next.config.js` must allow `https://w.soundcloud.com` on `script-src` and `connect-src` (plus `api.soundcloud.com` on `connect-src`), or `player/api.js` never loads and the bar stays at 0:00 while the iframe plays. Example: WeZ WhaTevR — *I Need You* (Zero Dark, release 2026-10-02, week `2026-09-28`). It was briefly filed as a mix and removed.

The same song can sit in a Top 10 and in New Releases. The “+” matches on the Beatport URL, so the vote is not counted twice.

**40 Breaks Vitales** (`chart_tracks`) is not an intake path. Since 27 Sep 2026 it is not listed on the public site. Rows stay for old saves and `?play=chart:` links. Tracks that existed only there were copied into New Releases or the archive by release date.

### Daily Beatport pass — 9:00 Madrid (Breaks) / 9:30 (artists)

One job, two doors, in this order. Code: `src/lib/beatport-genre-import.ts` (`runBeatportGenreImport`). The 9:00 Madrid alarm is **pg_cron** in Supabase (migration `121`; was 12:05 until 21 Dec 2026); the job runs on **GitHub Actions**, `.github/workflows/beatport-daily.yml` → `scripts/beatport-daily-import.ts`. It does not walk every artist on the site: door 1 is the first 140 names on the artist board (15 Oct 2026; it was the Top 100). Admin: `/administrator/imports` + `src/app/api/admin/imports/route.ts`. Tables: `chart_import_queue` (every decision), `chart_import_links` (Beatport URLs the editorial chat leaves for this pass), `chart_import_runs` (one row per pass). Migrations `089` and `098`.

A Beatport `/track/` or `/release/` pasted in the editorial chat is not opened on Vercel. If that track id is already in the catalogue or in the approval queue, the chat says so at once. If it is new, the URL is stored in `chart_import_links` and this pass reads it first, with GitHub’s Chrome, and publishes it (`publishFeaturedPick`). The 8 Oct window does not apply to these explicit links. A page that does not load stays pending for the next day. Up to 40 links per pass.

1. **First 140 on the board → published.** For every one of those names (`loadTopArtistKeys`, 140) that has `artists.beatport_id`, the pass reads `beatport.com/artist/<slug>/<id>/tracks?publish_date=2026-10-08:` — **any genre**, future dates included. Everything new is inserted in `chart_featured_tracks` in the ISO week of its release and logged as `approved / auto_top100`. It never shows up in Imports. The public board is still the Top 100. On 15 Oct 2026 Dubaxface and AceNoise were added to the follow list even though they sit outside that cut. On 12 Nov 2026 Wiguez, Periko and Tedy Leon joined the same list. On 6 Dec 2026 Jordi Slate joined it (Beatport and the profile spell Slate). On 9 Dec 2026 DJ Žaibas joined it (Beatport spells the credit Dj žaibas). On 12 Dec 2026 Ruler joined it (`/artists/ruler`, Beatport 825720). On 25 Nov 2026, 68 profiles with 10 or more votes and a Beatport link, sitting outside the cut, joined it too (`EXTRA_FOLLOW_NAMES`). The daily pass still reads 3 pages from 8 Oct; a one-off `--artist-all-pages` walks every page of that window. Tedy Leon has no profile: the pass opens his Beatport id anyway. WelderB and Welder B are the same credit: if either is in the 140, the 13:00 pass opens the Welder B page.
2. **Breaks listing → pending.** Then `genre/breaks-breakbeat-uk-bass/9/tracks?publish_date=<today in Madrid>:`. Only that day's releases, plus advances (a future date). Beatport sends 100 per page: a full page of those continues; the first page that already mixes older days keeps only today's tracks and the pass stops. It does not walk the listing back to 8 Oct (25 Nov 2026). Each track is identified by its **Beatport id** and by its **song identity** (`trackDisplayIdentityKey`: title + version + artists). Already in the catalogue, already in the queue, already taken by door 1, or the **same song re-uploaded under a new id → skipped** (`skipped_known`). Thierry D re-released 14 cuts on 8 Oct 2026 that had been on the site since April–August; the id-only check let them into the queue and they were discarded by hand. What survives goes to `chart_import_queue` as `pending`: the editor includes or discards it on `/administrator/imports`. If a credit (artist, split credit or remixer in `mix_name`) is one of those 140 — an artist with no Beatport profile, e.g. Hatstandy — it is published directly instead.

The public Breaks page you compare against is **releases**; the pass reads **tracks**. A release with seven remixes shows once there and one row per Breaks-tagged cut here (Budakid — *Dreams Stretched Beyond Remixes*: only *Is No Ova (Fort Romeau Remix)* is Breaks, so only that one is queued).

**Order and rhythm (14 Oct 2026; hours moved 21 Dec 2026).** The Breaks listing is read every day at **9:00 Madrid**, and `/administrator/imports` is written as soon as that listing finishes. A listing track that credits one of those 140 is still published directly that day. The first 140 profiles (door 1, any genre; until 14 Oct there were about 100) are read **every day at 9:30 Madrid** (was 13:00 until 21 Dec 2026; daily since 10 Nov 2026). The 9:00 job does not open them. They still read from 8 Oct onwards, future dates included, so a same-day release with no preview is in the catalogue that afternoon. `--artists` (the «artists» box on the 12:05 *Run workflow*) still reads both doors by hand. A page that does not answer in 40 s is skipped and the pass continues. Between every Beatport page — the Breaks listing and each Top 100 profile, including a Chrome retry after a blocked fetch — it waits 4 seconds, the same pause used when links are pasted by hand (`BEATPORT_BATCH_PAUSE_MS`). On 14 Oct Cloudflare answered «Just a moment…» (403) to the automated Chrome, on GitHub and on the PC alike. The 12:05 job sat in the artist profiles, GitHub killed it at 40 min and, because nothing was saved until the end, the approval screen stayed empty. Every profile was one more page for the filter: fewer pages a day, fewer reasons to block. The way for the 12:05 job to run on its own is Beatport's official API (our own client ID and secret, requested from Beatport). The key on the docs page is not ours and their terms do not allow using it. Until that arrives, tracks come in through the bookmark in the next section.

**«Send to Optimal Breaks» bookmark — the path until the API (night of 14 Oct 2026).** Automated Chrome, on GitHub and on the PC, gets Cloudflare's challenge and publishes nothing. This bookmark does bring tracks, because the page is opened in Narciso's everyday Chrome, the one that already passed the check. On the night of 14 Oct it showed up in the database: each page leaves a `manual` row in `chart_import_runs`, with publishes and with a queue. Until Beatport issues our own client ID and secret, New Releases and the Breaks queue come in this way. The 12:05 job stays (hour, two doors and GitHub are left as they are), but while the challenge blocks it, it brings no tracks. There is no second bookmark, no headed Chrome to click the checkbox, and no use of the client ID from Beatport's docs.

How to run it:

1. On `/administrator/imports`, in «From your Chrome», drag the black button to the bookmarks bar. The `javascript:` is saved at the moment it is dragged. A bookmark from before tonight only reads the listing; one from before the afternoon of 14 Oct sends a single page. After 45–60 s the window asks for it to be dragged again.
2. «Open Breaks listing» opens today in Madrid (and advances). If the check appears, pass it in that tab.
3. Click the bookmark on page 1 and leave the Beatport tab and the log window open. About 100 profiles, on the order of 15–20 minutes.

What it does, in this order:

1. **Breaks listing.** It reads the `tracks` query from `__NEXT_DATA__`, copies it to the clipboard and opens `/administrator/imports?beatport=1`. That tab answers through `postMessage`. If the browser cuts the link (`window.opener` empty), the page is pasted into the box: a paste sends that page and does not walk the profiles. Further listing pages are requested by the screen (`ob-beatport-next`). The tab fetches them with the editor's session, **2 s** pause, and stops on the first page that is no longer a full page of today (Beatport lists the newest first; a full page of already-known tracks from today still continues). Already in the catalogue or the queue, or the same song under another id → skipped. A Top 100 credit → published. The rest → pending. Server: `action: 'ingest'` → `ingestBeatportPage`.
2. **Top 100 profiles.** When the listing ends, `POST action: 'artist-urls'` (`top100ArtistTrackPageUrls`) builds `beatport.com/artist/<slug>/<id>/tracks` with `publish_date` from 8 Oct. The same tab fetches them (`ob-beatport-url`), **4 s** pause, up to 3 pages of 150 when the previous page brought something new. Those tracks are published in full, any genre (`publishesWholeArtistPage`), the same as door 1 of the pass. A known Beatport id, or the same title + version + artists, is not duplicated.

If the check appears midway (`ob-beatport-blocked`), the window gives the link: open it, pass the check and click the bookmark there. Progress is in `chart_import_runs` from the time of the click: one row per page (`seen`, `queued`, `auto_approved`, `skipped_known`). An empty `finished_at` is the page being saved.

**Live log window (14 Oct 2026).** «Fetch now» and the bookmark open a window with the pass as it runs: one line per step (page being read, Chrome fallback, each track sent to pending or published). The route answers in NDJSON (`streamJob` in `api/admin/imports/route.ts`). **Stop** (`action: 'stop'` → `stopOpenImportRuns`) closes any open row in `chart_import_runs`, GitHub's included. The pass checks its row between pages or profiles (the bookmark every 25 tracks), stops and keeps what it has saved. There is no real pause: a Vercel function cannot wait. «Run again» acts as a resume, because what is already saved is skipped. Hiding the window does not stop the pass. «Fetch now» changes to «See what is happening».

**Why mornings (21 Dec 2026: 9:00 / 9:30).** Narciso wants the day's tracks ready before the gym (~11). Beatport still puts the day's storefront live around 09:00 GMT (10:00 Madrid in winter, 11:00 in summer), so the 9:00 Breaks listing can be thin on some mornings; artist profiles already show scheduled dates. The workflow has two UTC slots (`0 7` summer, `0 8` winter for Breaks; `30 7` / `30 8` for artists). At 9:00 Madrid Breaks proceeds. If GitHub delivers the cron late and **today has no `ok` run**, it proceeds anyway (`hasOkImportRunToday`): on 9 Oct the 11:05 UTC job started at 19:25 and the old gate discarded it; by 15:44 on 10 Oct the 12:05 slot had not started. If today's pass already succeeded, the other slot exits without writing a run. A hour-gated skip leaves **no row** in `chart_import_runs`; a failure leaves `ok = false` with the first line of the error.

**The 140 profiles, every day at 9:30 (was 13:00; daily since 10 Nov 2026).** Until 10 Nov they were read on Saturdays only. The second job is `.github/workflows/beatport-artists.yml` → `scripts/beatport-daily-import.ts --artists-only`. It does not open the Breaks listing or the chat links: those stay at 9:00. It reads the profiles (any genre, future dates included) and publishes what is new. The alarm is pg_cron (migration `121`): `30 7 * * *` in summer and `30 8 * * *` in winter, `private.kick_beatport_artists()`, without `--force`. The other slot sees today's profiles already read (`hasOkArtistsRunToday`, `chart_import_runs.scope = artists`) and exits without a row. If it arrives before 9:00 it also exits without a row. If it arrives late and today's artist pass is missing, it runs. It shares the `beatport-daily` concurrency group with the 12:05 job: if the listing is still open, it waits and does not cancel it. `--artists` on the 12:05 workflow still reads both doors by hand. Do not put the profiles back on Saturday only.

**What actually rings (pg_cron).** GitHub's `schedule` is not a reliable alarm. The on-time alarm is **pg_cron** in Supabase (migrations `090` + `121`): it calls `private.kick_beatport_daily()` / `kick_beatport_artists()`. From 21 Dec 2026: Breaks at 7:00 UTC summer / 8:00 UTC winter (= 9:00 Madrid); artists at 7:30 / 8:30 UTC (= 9:30 Madrid). The other one sees today's pass already done and exits without writing a row. GitHub's own `schedule` stays as a spare: if it arrives late and that day has no `ok` run, the script proceeds anyway (`hasOkImportRunToday`). The token lives in the vault under `github_actions_dispatch` (it is not in the SQL or in Git).

**Where it runs (9 Oct 2026).** The pass reads ~100 Top 100 artist pages plus the Breaks listing with a real browser, one fresh context per page because of Cloudflare: **about 3 minutes with Chrome**, longer with Sparticuz's Chromium on a lambda. Vercel kills a function at **300 s**. The 12:05 cron on Vercel on 9 Oct started, never finished and was killed mid-read: no `finished_at`, nothing written, and the open row blocked any other pass for 15 minutes (`already-running`). So the scheduled pass moved to **GitHub Actions** (`.github/workflows/beatport-daily.yml`): `ubuntu-latest` has Google Chrome, there is no 5-minute limit, and the step runs the same `scripts/beatport-daily-import.ts` with the two repo secrets `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (set with `gh secret set` from the optimalbreaks token). `vercel.json` has **no `crons`** any more and the `/api/cron/beatport-releases` route is gone. Verified the same day with a manual dispatch: 98 profiles + listing read from GitHub in 3 minutes, Cloudflare let it through, `ok = true`. Runs: [Actions → Pase diario de Beatport](https://github.com/optimalbreaks/optimalbreakswebsite/actions/workflows/beatport-daily.yml); **Run workflow** there is the manual trigger (`force` = ignore the hour gate). Only **«Traer ahora»** still runs on Vercel (`/api/admin/imports`, 300 s): it now gets `budgetMs: 230_000`, stops reading when the budget is gone, saves what it read and closes the run with `ok = false` and *Tiempo agotado: leídas N de M fichas…* — partial by design; the GitHub pass completes it.

**Browser on Vercel** (only «Traer ahora» now). `playwright-core` 1.49 + `@sparticuz/chromium` 131 (`serverExternalPackages` + `outputFileTracingIncludes` in `next.config.js`, 2048 MB / 300 s in `vercel.json`). Two traps, both hit on 8 Oct 2026:
- Fluid Compute does not set `AWS_LAMBDA_JS_RUNTIME`, so Sparticuz does not unpack `al2023.tar.br` and the binary dies with `libnss3.so` missing. `openBrowserReader` sets `AWS_LAMBDA_JS_RUNTIME=nodejs22.x` before importing it, and deletes a half-extracted `/tmp/chromium` if `/tmp/al2023/lib/libnss3.so` is not there.
- Sparticuz's `args` are for Puppeteer: `--single-process` and a quoted `--headless='shell'`. With Playwright the process starts and dies at the first `newContext` (*Target page, context or browser has been closed* — the 10:10 UTC cron run). The launcher now strips both and passes `--headless=shell` with `headless: false` so Playwright does not add the new-headless flag the shell binary cannot run.
Locally the pass uses the installed Chrome (`channel: 'chrome'`), not Sparticuz. Beatport answers 403 (Cloudflare) to plain `fetch`; the browser path is the one that works.

**Runs on 8 Oct 2026.** 06:35 UTC local catch-up: 193 seen / 15 published (Ravesta, 9 Oct) / 0 queued. 06:43 UTC «Traer ahora» on Vercel: libnss3. 10:10 UTC cron: browser closed. 11:44 UTC local `--force`: **267 seen / 3 published / 51 pending / 213 known**. Checked the same day with the importer's own matching: **0 of the 51 pending rows credit a Top 100 artist.**

**Runs on 9 Oct 2026.** 10:05 UTC Vercel cron: killed at 300 s, row closed by hand. 10:13 UTC local `--force` (recovery): **461 seen / 16 published / 153 pending / 292 known** (Friday is release day). 10:19 UTC GitHub Actions manual dispatch: 379 seen, all known, `ok = true` — the pipeline from GitHub works. The job stays there; the alarm that starts it on time is the database.

**Run on 12 Oct 2026 (the first nobody started by hand).** 10:05 UTC, `workflow_dispatch` from pg_cron, `trigger = cron`, `ok = true`: **527 seen / 5 Top 100 published / 32 pending / 490 known**, from 10:05:27 to 10:08:18 UTC. That day's New Releases landed on their own. At 11:05 UTC the other alarm started the workflow and exited with «today's pass is already done»: there is no second row in `chart_import_runs`.

If a day fails anyway (red run in Actions, or no row dated today in `chart_import_runs`), either press **Run workflow** in Actions or run it from a PC:

```powershell
$env:NODE_TLS_REJECT_UNAUTHORIZED='0'; npx tsx scripts/beatport-daily-import.ts --force
```

**PC catch-up (23 Dec 2026).** GitHub’s Chrome is often stopped by Cloudflare, and a hung artists run can sit open. On Narciso’s PC a scheduled task **OptimalBreaks Beatport catch-up** runs at 9:30, 10:00 and 10:25 Madrid (`StartWhenAvailable`: if the PC was off, it runs when it comes on):

```powershell
$env:NODE_TLS_REJECT_UNAUTHORIZED='0'; $env:OB_NO_SYSTEM_CA='1'; npx tsx scripts/beatport-daily-import.ts --if-needed
```

`--if-needed` closes a hung open row (40 min, or 15 min with `seen` still 0), skips if a healthy pass is still reading, and launches only what lacks today’s `ok` (Breaks from 9:30; artist profiles from 10:00). If both already succeeded, it exits.

**Where a published track shows up.** A track that enters through the pass or «Incluir» is a regular `chart_featured_tracks` row: it appears on `/charts` (its week) **and** in the «On Optimal Breaks» accordion of the artist and label profiles (`fetchArtistFeaturedPicks`, by `artist_names_text` and remixer). The two reads go through the Data Cache under different tags (`public-charts` and `public-catalog`); the import and `decideImport` invalidate **both**. Until 9 Oct 2026 only the charts tag was invalidated, so the profile lagged up to 5 min behind `/charts` (Dub Elements — *Poisioned By Bass*). The GitHub script goes through `/api/revalidate` with `catalog: true`, which already covered both.

**Same insert as always.** `publishFeaturedPick` performs the same `insert` as the admin link import (`featured-import`): same columns, week from the release date, remixer in `artists[]`, `spotify_url`/`tidal_url` set to `null`. The only manual step the old flow had was the streaming match after publishing a week. Since 9 Oct 2026 the same workflow does it after the pass: `spotify-match-charts.mjs --service=spotify|tidal --table=featured --from=<today−14 d> --until=<tomorrow>` (repo secrets `SPOTIFY_*` / `TIDAL_*`). Released tracks only: an advance is not in the stores yet and the `charts-enlaces-streaming` rule already hides its buttons. Tracks the store did not have yet are retried daily for two weeks. Those steps run with `continue-on-error`: a Spotify 429 quota cut does not turn the pass red.

`--force` skips the hour gate and logs `trigger = manual`. Safe to repeat: known ids and identities skip. If a run row is stuck open (no `finished_at`, more than 15 minutes old) the next pass ignores it; younger than that, close it by hand before retrying.

**Do not:** filter `release_date > today` (advances are a feature), delete queue rows to "clean up", move the cron back to midnight, put the schedule back on Vercel (300 s), re-add `--single-process`, infer the week from the paste date, or expect Top 100 tracks in Imports — they are already on `/charts`.

## Beatport: weekly chart vs Top 10 on profiles

### `/charts` — progressive loading (Sep 2026)

**Why.** By late September 2026 the catalogue behind `/charts` was ~36 New Releases weeks plus **989 archive editions** (~11,200 rows, ~10 MB of PostgREST JSON). The page fetched and rendered all of it on every request: Vercel returned **5xx** on `/es/charts`, and even when it survived, expanding a year with ~1,900 rows froze the tab. Fixed on 28 Sep 2026 (`5b13320f`, `e2ac4a89`).

**Model.** The server renders only the **outline**; the tracks of a section are fetched when that section is opened or played.

| Piece | Where | What it does |
|---|---|---|
| `loadChartsOutline(supabase)` | `src/lib/charts-sections.ts` | Slim selects (`id, link_url, release_date, release_year, chart_edition_id`) over published editions, read in **cursor pages** (`fetchAllPagesByCursor`, 11 Nov 2026; never parallel OFFSET pages) → `pickWeeks[]` (week, **count**, edition number, `isLatest`) and `archiveYears[]` (year, **count**, vinyl + digital deduped exactly like the full render). Counts on every header are real, no rows shipped. |
| `loadPickWeek(supabase, week)` | same | Full rows of one New Releases week (`select('*')`, non-archive picks only). |
| `loadArchiveYear(supabase, yearKey)` | same | Featured rows whose release falls in that year (`release_date` range **or** `release_year`) + `chart_vinyl_tracks.year`, deduped (`vinylTrackDedupKey` / lowercase `link_url`) and returned as `ArchiveSectionRow[]` (`{kind:'vinyl'|'featured', …, weekDate}`). `__unknown_year__` = rows without any date. |
| `locateChartTrack(supabase, id)` | same | Given a featured or vinyl UUID, returns `{kind:'picks', week}` or `{kind:'archive', year}`. Used by deep-links. |
| `GET /api/public/charts/section` | `src/app/api/public/charts/section/route.ts` | `?kind=picks&week=YYYY-MM-DD` → `{tracks}`; `?kind=archive&year=YYYY\|__unknown_year__` → `{rows}`; `?kind=locate&id=<uuid>` → `{target}`. Reads through **`createCachedSupabase(300, [PUBLIC_CHARTS_CACHE_TAG])`** (Data Cache, same 5-minute policy as every public read). |
| `src/app/[lang]/charts/page.tsx` | | Renders the **h1 + subtitle immediately** and streams the body: `<Suspense fallback={<LoadingBreaks/>}><ChartsBody/></Suspense>`, where `ChartsBody` (async server component) calls `loadChartsOutline` + artist/label slug maps and mounts `<ChartView hideHeader sharedLandingHandled>`. A shared `?play=` is resolved in the same request (`resolveSharedLanding`) and **`SharedTrackLanding` is painted before that Suspense**, so the popup is in the first HTML, above «Cargando los charts». Same look as `/topalltimes` (header on top, fanzine loader below). No route `loading.tsx` on purpose — it would flash the loader alone before the header. Still `dynamic = 'force-dynamic'` (`?week=`, `?play=`). |
| `ChartView.tsx` | | Client state: `pickByWeek`, `archiveByYearLoaded` (stored **already sorted** A–Z), `pickPhase` / `archivePhase` (`loading` / `error` + retry button), `archiveVisible` (rows painted per year), `pendingPlayAll`. |

**Client behaviour.**

- **Open a week / year** → `loadPicks(week)` / `loadArchive(year)`: one fetch per section, guarded by a `Set` ref so a section is never requested twice. Inline «Cargando temas…» while it arrives; «No se han podido cargar. Reintentar.» on failure.
- **Archive years render in chunks of `ARCHIVE_PAGE = 60`.** A `RevealMoreRows` footer (`IntersectionObserver`, `rootMargin: 400px`) paints the next 60 as you scroll, and doubles as a «Ver más (N restantes)» button. Sorting happens once when the rows arrive; the «play all» bundle and the row→index map are memoised per year (`archiveBundles`), not recomputed per render. That is what stopped the freeze.
- **▶ Play all without expanding.** Every week/year header with `count > 0` shows the play-all button even before its rows exist. Clicking it sets `pendingPlayAll = 'archive-<year>' | 'picks-<week>'`, fetches the section, and when the rows land an effect opens the section, calls `playFromIndex(section, bundle, 0)` and arms the «Toca para escuchar» modal as fallback (the ⌘K pattern: the `play()` no longer runs inside the click gesture, so mobile WebKit may block it — the modal auto-closes if playback actually started). «Play all» always queues the **whole** section, not just the 60 rows painted.
- **Deep-links keep working** without the catalogue in memory. Shared `?play=featured:|chart:|vinyl:<id>` already shows **`SharedTrackLanding`** in the first HTML (see *Direct landing on `/charts`* above). ChartView still calls `?kind=locate`, opens the week/year (revealing extra weeks past the first 10 if needed), fetches it, **reveals rows up to the target** (`revealArchiveRow`), scrolls + flashes the row, and strips `?play=`. With `sharedLandingHandled` it only **extends the queue** (`extendPreviewQueue`, same `src`, no restart) and does **not** arm a second tap modal. ⌘K `#chart-row-<id>` / `#chart-vinyl-row-<id>` + `?play=1` is unchanged: play attempt, then the provider overlay if the browser blocks it. Share URL formats are unchanged.
- **Cross-section save grouping** (`canonicalGroups` → `SaveTrackButton relatedRefs`) is computed over the sections loaded so far.

**Do not** bring the full-catalogue fetch back into `page.tsx`, switch the section API off the cached client, render a whole year at once, move `SharedTrackLanding` inside the charts Suspense, or arm `TapToPlayOverlay` on a link the server landing already handled. If a year gets slow again, tune `ARCHIVE_PAGE`, not the architecture. Cursor rules that still apply: `supabase-cache-lecturas-publicas`, `reproductor-exclusion-audio` (shared links → modal, portal above the cookie banner), `charts-ids-inmutables-saves`.

## Local verification — 28 Sep 2026 (evening)

The audit of the player, of `/charts` / `/events` / `/mixes` loading, and of PostgREST paging was already in the working tree. This pass compiled it, cleared lint on those files, and exercised it at `http://localhost:3000`. **Not pushed.** Migration `082_growth_indexes.sql` was already applied and was not touched. Preview autoplay / background watchdogs were not changed. Spanish write-up, same facts: [README.es.md — Verificación en local](./README.es.md#verificación-en-local--28-sep-2026-noche).

### Build

| Check | Result |
|---|---|
| `npm run build` (Next 16.3.3, Turbopack) | OK before the lint-only edits: TypeScript 12.4 s, 134 pages. |
| `npx tsc --noEmit` | OK after those edits. `next build` was not re-run while the dev server held `.next` (Dropbox `EPERM` on rename). |
| ESLint on the audited files | 0 errors, 0 warnings. |
| `npm run lint` on the whole repo | Still red: **172 pre-existing errors**, none in this round’s files (`admin-chat.ts`, `supabase.ts`, cookie banner, …). Left as they were. |

`eslint -f unix` exits 2 because that formatter is no longer shipped with ESLint. That is not a code failure.

### Lint edits (behaviour kept)

React Compiler rules (`set-state-in-effect`, `immutability`, `preserve-manual-memoization`) flagged the round. No optimisation was reverted to silence them.

- **`DeckAudioProvider`:** `isPlaying` and `currentTrack` are derived from the crossfader and `playingA` / `playingB`. The initial deck index stays in an effect (a render-time random index would mismatch SSR). `stopMixInternal` is declared **before** `togglePlaySide`. Next-track preload uses `assignAudioSrc` (`src/lib/audio-unlock.ts`). The element that is already playing does not: a matching `src` is left alone so gesture-started audio is not cut.
- **`proxy.ts`:** locale checks use `isLocale()`. Missing `getClaims` still falls through to `getUser()`.
- **`useUserData.ts`:** favourite rows are concretely typed. The fetch on user change stays in `useEffect`.
- **`EventsExplorer` / `YouTubeEmbed`:** filter reset and the autoplay latch happen during render. The calendar portal and `embedSrc` (needs `window.location.origin`) stay in an effect.
- **`artists/page.tsx`:** the `bp_first:beatport_top_tracks->0` select was already cast. It was not removed.

### Browser (dev, anonymous)

| Check | Result |
|---|---|
| `/es/charts` week 2026-09-21 | OK. Accordion, Body Control and Nose Bleed. Request `kind=picks&week=2026-09-21`. |
| Archive 2024 | OK. `kind=archive&year=2024`, 1825 rows. |
| Play / next / previous | OK. Nose Bleed → Off the Rails → Nose Bleed. |
| `Cache-Control` on `/api/public/charts/section` | OK. `public, s-maxage=300, stale-while-revalidate=600`. |
| `/api/audio-proxy` with `Range: bytes=0-1` | OK. **206**, `Content-Range: bytes 0-1/1440899`, `audio/mpeg`. |
| YouTube posters on `/es/mixes` | OK. `loading="lazy"`. `src` is `/api/og/image-proxy?src=https://i.ytimg.com/...`. The browser does not request `i.ytimg.com` directly. |
| SoundCloud | OK. Zero iframes on entry. Clicking the poster mounts `w.soundcloud.com/player` with `visual=true` and `auto_play=true`. |
| «Ver más» on mixes | OK. 74 cards → 98 (+24). |
| Broken MP3 mix | Not executable. All 105 `/es/mixes` rows have `audio_url` null. The warning and the ▶ retry live on the mini-bar (`mixError` → `playMix` again). |
| «Ver más» on `/es/events` | OK. 2026 starts at 40 and continues in steps of 40. |
| Events calendar | OK. No «Ver más». 2026: 58 days with events — the full year. |
| One `saved_mixes` request | Not executable without a session. Logged out, `useFavoriteToggle` fetches nothing. Logged in, the module store issues **one** in-flight query per type, shared by every card. |
| Home deck and crossfader | OK. ▶ on deck A switches to ■ STOP on the same track (EPIC ODYSSEY) and `document.title` follows it. Deck B stays stopped. The crossfader stays at **0** (idle used to be 50 and jumped when the engine mounted). |
| Service worker | Code review OK, not run via `npm start`. Dev does not register it. Audio, video, a `Range` header, `/music/`, audio extensions and cross-origin requests return **before** any `respondWith`. `CACHE_NAME` is `ob-v6`. |

### Left as noted

- `#mix-<id>?play=1` waits one frame and **160 ms** before looking up the card. A slower render skips the scroll.
- The 2026 calendar had about 90 distinct names in `aria-label`s and 88 in the fully expanded list. The gap is two, not a 40-card slice: a multi-day event, or a name that already contains ` · ` (day buttons join names with that separator).
- Whole-repo `npm run lint` stays red because of those 172 errors outside this round.

### New Releases (editorial picks on `/charts`)

> **Invariant rule:** each featured pick belongs in the **`week_date`** edition, defined as **the ISO Monday of the calendar week that contains that track's release date** from the store (Beatport: `publish_date` in scraped `__NEXT_DATA__`). The day you paste URLs, chat cadence, or “the next timeline row” does **not** choose the bucket; see `.cursor/rules/charts-new-releases-supabase.mdc`.

- **What the live site reads:** **`chart_featured_tracks`** in Supabase (`chart_editions.week_date`). The route **`/[lang]/charts`** never reads **`data/charts/picks/*.json`** directly.
- **`chart_editions.week_date` is the ISO Monday starting the Beatport release week** (store `publish_date` from embedded `__NEXT_DATA__`). Do **not** derive it from chat cadence (“latest JSON + 7 days”) or the day pasted URLs arrive.
- **Git / JSON-only updates:** Editing `data/charts/picks/<week>.json` or running **`scripts/_append-batch-nr-from-releases.mjs`** (Beatport crawl → singles into one **or multiple** `<monday>.json` files when release weeks differ) updates **repository files only**. Production row counts stay stale until Supabase is synced.
- **Publish picks to Supabase:** `npm run db:chart:featured -- data/charts/picks/<week>.json` (same as **`run chart-featured-file`** via `npm run db:guia`). Optional flags on `chart-featured-upsert.mjs`: `--create-edition`, `--enrich-release-dates`, `--write-json`, `--verbose`. On corporate TLS inspection use `node --use-system-ca scripts/chart-featured-upsert.mjs …` (npm cannot pass `--use-system-ca` via `NODE_OPTIONS`).
- **Admin path (writes DB directly):** `/[lang]/administrator/tracks` → Beatport URL import (**`/api/admin/featured-import`**). No mandatory JSON upsert afterward.
- **Remixer = artist credit (Aug 2026):** Beatport stores the original in `artists[]` and the remixer in `remixers[]` / `mix_name` (`PhoenixRising Remix`, `Jem Haynes Remix`). On this site the remixer is the **producer of the breakbeat version** and must appear as a named credit: import merges `artists` + `remixers` + names parsed from `mix_name` (`src/lib/remixer-credits.ts`, `scripts/lib/remixer-credits.mjs`); `ArtistNames` appends them on every track row; artist pages and the **artist board** (`/topalltimes`) credit the remixer (deduped if already in `artists[]`). Skip generic mix labels (`Original Mix`, `VIP Remix`, `Breakbeat Remix`, year-only `2026 Remix`). Re-apply to live rows + pick JSON: `node scripts/chart-featured-upsert.mjs --backfill-remixer-credits` (UPDATE only, same UUIDs).
- **Friday release-day congestion:** Labels worldwide often ship on **Fridays**, so Beatport sees **heavy traffic + scraping load**. Expect **more `403`/timeouts/flaky headless** than mid-week; retry **Saturday morning** or raise **`BEATPORT_BATCH_PAUSE_MS`** — same batches often succeed the next day without code changes.
- **Vinyl editorial block:** **`npm run db:chart:vinyl -- …`** (`chart-vinyl-upsert.mjs`). Identity for an existing cut is the **YouTube video id** (`vinylIdentityKey` in `scripts/lib/chart-vinyl-track-key.mjs`) so a re-upsert **keeps the same UUID**. **Backfill New Releases from 40 Breaks history:** **`npm run db:chart:backfill-new-releases`**.
- **Archive YouTube vs Beatport:** team YouTube discoveries go to **`chart_vinyl_tracks`** (archive by **release year**, including 2026). If the same song is on Beatport or Bandcamp and the release is **2012 or later**, use **`chart_featured_tracks`**: New Releases by **week** when the release is on or after 2026-01-01, Archive Picks by **year** when it is earlier. Do **not** add a parallel YouTube row. A YouTube of a track released **before 2012** stays on YouTube and the store row of that same mix is removed. The archive UI does not cross-dedupe vinyl vs featured. Full map: [How songs enter the catalogue](#how-songs-enter-the-catalogue). Policy: **`.cursor/rules/charts-youtube-vs-beatport.mdc`**.
- **Immutable row IDs (do not orphan My Tracks):** `chart_tracks.id` / `chart_featured_tracks.id` / `chart_vinyl_tracks.id` are what `saved_chart_tracks.track_id` stores. Weekly sync **UPDATEs** the live row (40 Breaks = Beatport URL, New Releases = `link_url`, vinyl = YouTube id). **Never** delete+insert the same song (that minted new UUIDs in 2026 and dropped user saves). New UUID only for a track that is not already in that edition. Removing a pick from the week may delete the catalogue row; saves **with `snapshot`** still render. Rebind orphans that still have a URL: `node scripts/saved-tracks-rebind.mjs`. Cursor rule: **`.cursor/rules/charts-ids-inmutables-saves.mdc`**.

### «Open on Spotify» / «Open on TIDAL» links on `/charts`

Every row in **New Releases** and in the digital archive (`chart_featured_tracks`) shows a **SPOTIFY** button (`SpotifyLinkButton` in `ChartView.tsx`) so users with a Spotify account can hear the full track there (we cannot host full audio — no licensing). Two modes:

- **Verified link** — column **`spotify_url`** on `chart_tracks` + `chart_featured_tracks` (migration **`066_charts_spotify_url.sql`**), filled by **`npm run db:chart:spotify`** (`scripts/spotify-match-charts.mjs`): Spotify Web API search via **client-credentials** (env `SPOTIFY_CLIENT_ID` + `SPOTIFY_CLIENT_SECRET`; app owner needs Premium since Feb 2026, but no per-user OAuth is involved). Matching is conservative (normalized title + at least one artist must match; «Original Mix» is treated as no suffix); ambiguity leaves `NULL`.
- **Search fallback** — rows without `spotify_url` link to `open.spotify.com/search/<artists title>`, so the button works even before matching runs.

**TIDAL** works the same way via `--service=tidal` (`npm run db:chart:tidal`, column **`tidal_url`**, migration **`067_charts_tidal_url.sql`**, env `TIDAL_CLIENT_ID` + `TIDAL_CLIENT_SECRET` from developer.tidal.com — no Premium requirement, no daily quota observed; endpoint `GET /v2/searchResults?filter[query]=…&include=tracks.artists`, JSON:API). One editorial difference (deliberate, user-approved): the **TIDAL button only renders with a verified link** — no search fallback — because its breaks catalog is thinner and a third always-on button would clutter rows.

**Buttons** live in `TrackShareButton.tsx` (`SpotifyLinkButton`, `TidalLinkButton`, `BeatportLinkButton`): **circular brand-logo buttons on mobile AND desktop** (34px / 30px, official simple-icons paths, tooltip = service name; Spotify = official green `#1ED760` with black logo per Spotify branding, Beatport = black with `#01FF95` "b", TIDAL = paper with black diamond). Used across `/charts` (New Releases and the digital archive), artist/label **Beatport Top 10** (`BeatportTopTracks.tsx`; Spotify there uses search fallback since the JSONB snapshot has no columns), the profile **On Optimal Breaks** list (`ArtistFeaturedTracks.tsx`) and **My Tracks** own + public list (`TracksSection.tsx` + `/api/public/user-tracks`). YouTube archive rows deliberately have no Spotify/TIDAL button. **Bandcamp (12 Nov 2026):** a Beatport row can also store `bandcamp_url` (migration `110_chart_featured_bandcamp_url.sql`). `BandcampLinkButton` is a teal circle after Beatport, only when that URL is set. A track whose platform is already Bandcamp keeps the text pill and does not get a second circle.

**App vs. web (do not "fix" with deep links):** all buttons use plain `https://` URLs on purpose. The OS itself opens the native app when installed and the browser otherwise — there is no web API to detect an installed app, and forcing `spotify:` URIs shows scary browser dialogs for users without it. Known Spotify limitation: the **search fallback** page (`open.spotify.com/search/…`) on mobile web **without a logged-in session** shows "recent searches/browse" instead of results; direct track links work fine logged-out. This self-heals as matching converts fallbacks into direct links.

Weekly syncs never wipe matches: the 40 Breaks RPC (`apply_chart_tracks_row_updates`) does not list the columns, and `chart-featured-upsert.mjs` only sends `spotify_url` / `tidal_url` / `bandcamp_url` when present in the JSON. **After publishing each new edition run** `npm run db:chart:spotify -- --week=<monday>` **and** `npm run db:chart:tidal -- --week=<monday>`. Spotify's Development Mode has a **daily per-account quota** (~1,300 searches): on 429 `QUOTA_EXCEEDED` the script exits cleanly with a summary and resumes where it left off next run (it only processes NULL rows). A button that lets every visitor add tracks to their own Spotify is **off the table**: since Feb/Mar 2026 Development Mode apps allow max 5 allowlisted users and Extended Quota Mode requires ≥250k MAU organizations.

**Playlist «Temazos 2026».** Narciso's account does receive them. `npm run db:spotify:temazos` (`scripts/spotify-temazos.mjs`) appends the same cut `/topreleases` shows, live: most voted when the period ends before 6 Oct 2026, the 20 most played from that date on. It does not duplicate or remove tracks. First run: `npm run db:spotify:temazos -- --auth` (Spotify app Redirect URI `http://127.0.0.1:8888/callback`; the refresh token stays in `.env.local`). Publishing a fortnight or a quarter runs it. The public page is `/channels`, with the [TEMAZOS 2026](https://open.spotify.com/playlist/1IeXy1JkoPIRpX9TPCuPYI) player.

**`/voices` — «El breakbeat no es solo la música» (10 Nov 2026).** Three blocks: the music (link to Tracks), the listeners (Top histórico, Top novedades, Almas gemelas, Parkineo) and the breaks communicators: people who spread the scene, artists or not. Launch set: Cigui9 + JottaFrank (ONDE BASS, a producers' contest judged on YouTube), Kultura Breakz (DJ Kultur's weekly breakbeat radio show, YouTube + Twitch; added the same day), Onda Canalla (interviews from Cádiz, Morpheus Black; its channel also posts off-topic videos, so it filters by title too), Dirty Kitchen Rave (Twitch shows + Podbean podcast, Afghan Headspin and DJ Brownie), Jan-B (PEPINARDOS / +PEPINO / Top Breakbeat reels on Instagram; the last 10 of his YouTube playlist `PL8Y_-ucbHkkodjJSerMUaiQxn9aXprL2q` open in a vertical card fitted to the window (X to close, button to YouTube, no full-page dim) and do not play inside the small card; the public feed only carries 15) and Lady Waks (11 Nov 2026: the In Da Mix playlist `PLdzvmaI0yB463AYQIS5qPFkT6Bh0O__zR` on @DjLadyWaks, Record Club sets on Radio Record that kept breaks in circulation through the years the genre left the centre). A playlist is not a reel: landscape sets use the same 16:9 cards as a channel. The vertical card is only `verticalVideos` (Jan-B). A Jan-B reel that tags @optimal.breaks is a favour, not the rule: do not write on his card that the reels are posted with Optimal Breaks. Cigui9 also streams on Twitch (twitch.tv/cigui9). Data lives in `SCENE_VOICES` (`src/content/channels.ts`), no table: a new communicator is one entry, added by the agent when Narciso asks. A YouTube channel brings its latest videos on its own (RSS, 5 min cache; `youtubeKeywords` filters by **title**, because Cigui9 also posts non-breakbeat videos whose description mentions breakbeat). Click-to-play only (`LazyYouTubeEmbed`). A podcast RSS lists its last episodes as links. Twitch and Instagram are outbound links only: no embeds outside the playback coordinator. Any video from those channels that names Optimal Breaks in its title or description shows up in «Hablan de nosotros» automatically (the Godino interview on ONDE BASS will land there when it is published).

---

- **Historical 40 Breaks rows (`chart_tracks`)** — `npm run db:chart` runs `scripts/chart-40-breaks.mjs`. Those rows are **not listed** on the public site (27 Sep 2026). They stay for saves and old `?play=chart:` links. Tracks that existed only there were copied into New Releases (2026, by release week) or Archive Picks (earlier years). Optimal’s curation is **New Releases** and the archive, plus each profile’s Top 10. See [How songs enter the catalogue](#how-songs-enter-the-catalogue).
- **Top 10 sales on Beatport** — `npm run db:beatport:top -- artist <slug> <beatport_id>` or `label <slug> <beatport_id>` runs `scripts/beatport-top-tracks.mjs`: fetches the public Beatport page, reads embedded **`__NEXT_DATA__`**, extracts the **top-10-tracks** query, and **`UPDATE`s** the matching row in **`artists`** or **`labels`** by `slug` (`beatport_url`, `beatport_id`, `beatport_top_tracks`, `beatport_top_tracks_updated_at`). Requires migration **`046_beatport_top_tracks.sql`** and **`NEXT_PUBLIC_SUPABASE_URL` + service role / secret key**.
- **Finding `beatport_id`** — Open the artist or label on [Beatport](https://www.beatport.com); the canonical URL is `/artist/<slug>/<id>` or `/label/<slug>/<id>`. Pass the same `slug` as in Optimal Breaks (e.g. `deekline` → `https://www.beatport.com/artist/deekline/3171` → `3171`).
- **Batch refresh** — `npm run db:beatport:top -- --all-artists` or `--all-labels` walks every row that already has **`beatport_id`** set (staggered requests). Add **`--missing-only`** to refresh only rows whose **`beatport_top_tracks`** is empty/null. **`--dry-run`** prints previews without writing.
- **Fill missing accordion data (artists)** — `npm run db:beatport:top -- --fill-missing-artists` selects artists with an empty Top 10 list: first **`UPDATE`**s anyone who already had **`beatport_id`** (using the slug from **`beatport_url`** when present), then **searches Beatport** by **exact catalogue `name`** for remaining rows to discover **`beatport_id`**. Optional **`--limit=N`** (testing). Takes several minutes site-wide (~1.5 s pacing per scrape); some artists have **no** Beatport listing or Beatport exposes **zero** chart rows, so the hero accordion still stays hidden until tracks exist.
- **Cloudflare 403 («Just a moment…»)** — Beatport sits behind Cloudflare. Plain HTTP fetch from a clean IP works (this is how the batch above got 177 artists in one go), but **once a single IP issues ~200 sequential scrapes Cloudflare flags it for several hours** and every following request returns `403`. Three options: (1) wait 4–24 h for the IP to be released and rerun the same `--missing-only` / single-artist command; (2) rerun **from a different IP / network**; (3) use `--headless` (e.g. `npm run db:beatport:top -- artist <slug> <id> --headless`), which spins up **Playwright + Chrome** to pass the JS challenge — useful from machines whose Chrome cookies / fingerprint Cloudflare already trusts. Requires `npm i -D playwright` + `npx playwright install chrome` (or `chromium`). The flag also works on `--all-artists`, `--all-labels` and `--fill-missing-artists`.
- **TLS `UNABLE_TO_VERIFY_LEAF_SIGNATURE` ("fetch failed" en Node)** — En redes corporativas con **SSL inspection** (Acttax, muchas VPN/firewall), el certificado que ve Node es re-firmado por una CA interna. Node 20+ **no usa el truststore del SO por defecto**, así que `fetch` muere con `UNABLE_TO_VERIFY_LEAF_SIGNATURE` (visible como **`fetch failed`**). Afecta a **todos** los scripts que pegan a Beatport / Supabase por HTTP: `chart-40-breaks`, `beatport-top-tracks`, `chart-featured-upsert --enrich-release-dates`, `enrich-chart-artists-agent`, `generar-sello-agente`, ad-hoc bajo `scripts/_*`, etc. **Solución limpia (sin desactivar TLS):** lanzar **`node --use-system-ca`** (lee la CA de Windows/macOS) — available from **Node ≥ 22.15** (and recent Node 20).
  - Invocar con `node` directo: `node --use-system-ca scripts/<lo-que-sea>.mjs …`
  - Para los entry-points que se llaman vía `npm run …`: NO se puede usar `NODE_OPTIONS=--use-system-ca` porque **npm rechaza ese flag** (`--use-system-ca is not allowed in NODE_OPTIONS`). Workaround: invocar directamente con `node --use-system-ca scripts/<archivo>.mjs <args>` (saltándose npm), o configurar `NODE_EXTRA_CA_CERTS` a nivel de SO apuntando al `.pem` de la CA del proxy.
  - Alternativa: variable persistente del SO **`NODE_EXTRA_CA_CERTS=C:\ruta\ca-corporativa.pem`** (esa sí la acepta npm).
  - **`guia-base-datos.mjs`** auto-prepends `--use-system-ca` for child Node processes when major ≥ 20. On Node builds that **reject** the flag (e.g. **22.14**), set **`OB_NO_SYSTEM_CA=1`** so children start without it, and use **`NODE_TLS_REJECT_UNAUTHORIZED=0`** only for that shell session if Supabase/OpenAI still fail certificate checks.
  - **No recomendado como default permanente:** `NODE_TLS_REJECT_UNAUTHORIZED=0` (desactiva la verificación TLS para todo el proceso).
- **UI** — `src/components/BeatportTopTracks.tsx` (client): accordion in the **hero** of `/[lang]/artists/[slug]` and `/[lang]/labels/[slug]` when tracks exist. Previews use **`/api/audio-proxy`** (allowed Beatport sample hosts); artwork uses **`next/image`** (optimized/proxied) like the main chart. Track rows are **visually identical** to `ChartTrackRow` (same `PositionBadge`, artwork size, title/artist/label/year layout, BPM/key badges, BEATPORT button). Playback uses the **global `preview` mode** via **`usePreviewAudioGated`** → the persistent `MiniPreviewBar` (see [Global audio system](#global-audio-system-lazydeckaudioprovider--deckaudioprovider)). The **`+`** save button is also wired (same canonical dedupe as charts): saving a Top 10 track adds it to the user's **My Tracks**, and a track saved elsewhere already appears in green here.
- **JSON upsert** — Optional `beatport_id` and `beatport_url` on `data/artists/*.json` / label JSON are passed through **`npm run db:artist` / `db:label`** (`scripts/lib/artist-upsert.mjs`, `label-upsert.mjs`). They do **not** include `beatport_top_tracks`; refresh rankings with **`db:beatport:top`** after setting the ID.

---

## NPM scripts (database & content)

| Script | Purpose |
|--------|---------|
| `npm run db:artist -- data/artists/<file>.json` | Upsert **one artist** from JSON (`slug` is the natural key). |
| `npm run db:artist:ensure -- data/artists/<file>.json` | Compare JSON vs Supabase row; run upsert if bios / `real_name` differ. |
| `npm run db:migrate` | Execute all `supabase/migrations/*.sql` in order via **Postgres** (requires connection string or password in env). |
| `npm run db:migrate:raveart` | Run only **`010_raveart_organizations.sql`** and **`011_raveart_gallery_events.sql`** (safe on DBs that already have `001`–`009`). Same Postgres env as `db:migrate`. |
| `node scripts/seed-supabase.mjs --files <name>.sql …` | Run an explicit list of migration files by basename (no path traversal). |
| `npm run db:seed` | Run `002_seed_data.sql` only (Postgres). |
| `npm run db:verify` | Row-count sanity check via **Supabase HTTP API** (`NEXT_PUBLIC_SUPABASE_ANON_KEY` or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). |
| `npm run db:artist:agent -- <slug> "Name"` | OpenAI (+ optional SerpAPI) → **UPSERT** `artists` by default; `--json-only` / `--save-json` for file-only or copy. See [`docs/ARTIST_AI_AGENT.md`](docs/ARTIST_AI_AGENT.md). |
| `npm run db:artist:agent:all` | Regenerate **all** artist rows in Supabase via the agent (API credits); optional `--save-json` for `data/artists/` copies. |
| `npm run db:artist:photo -- <slug>` | SerpAPI Google Images + OpenAI → download valid image bytes → Storage `media/artists/<slug>/portrait.*` → UPSERT `artists.image_url`. Skips slugs with editorial portrait in `public/images/artists` (see map) unless `--force-rephoto`. |
| `npm run db:artist:photo:repair` | Same script with **`--repair`**: queue from Supabase — missing `https://` image, broken URL (HEAD), or bad prior upload; re-search; on failure set `image_url` **null** (UI punk fallback). Editorial `public/images/artists` slugs excluded. |
| `npm run db:artist:sync-public-portraits` | For each slug in **`data/artist-public-portrait-map.json`** with a matching file under **`public/images/artists/`**, set `image_url` to `/images/artists/<file>.webp` and UPSERT. |
| `npm run db:timeline` | Insert **missing** artists from `src/lib/artists-timeline.ts` (`ARTIST_ERAS`, same names as `/artists`) via **Supabase API** (service/secret key). Skips slugs already in `artists`. |
| `npm run db:timeline:sql` | Regenerate `009_artists_from_artist_eras_timeline.sql` (optional; for migrations without running the script against prod). |
| `npm run db:user-list` | Insert **missing** artists from the extended name list in `sync-user-list-artists.mjs` (short **placeholder** bios until you enrich with agent + `db:artist`). |
| `npm run db:events:enrich -- <slug>` | **Enrich** an existing event: SerpAPI web + OpenAI fill date, lineup, descriptions, venue, tags, etc. Add `--with-poster` to also search for the poster image. `--dry-run` previews changes without writing. |
| `npm run db:events:poster -- <slug>` | Search for event **poster/flyer** via SerpAPI Google Images + OpenAI; upload to Storage `media/events/<slug>/poster.*` and update `events.image_url`. |
| `npm run media:upload -- <local-file> <path-in-bucket>` | Upload a file to Storage bucket **`media`** (service/secret key); prints public URL + sample SQL for `image_url`. |
| `npm run db:beatport:top -- artist <slug> <beatport_id>` | Scrape Beatport **Top 10** for that **artist** → update `beatport_top_tracks` (+ URL/ID/timestamp) in Supabase. Same pattern: `label <slug> <id>`. Flags: `--all-artists`, `--all-labels`, `--missing-only`, `--fill-missing-artists [--limit=N]`, `--dry-run`. See **Beatport: weekly chart vs Top 10 on profiles**. |
| `npm run db:chart` | Weekly **genre chart** pipeline (`chart-40-breaks.mjs`); not the same as per-profile Top 10. |
| `npm run db:chart:featured -- data/charts/picks/<week>.json` | **New Releases** UPSERT (`chart-featured-upsert.mjs` → `chart_featured_tracks`). Required after batch/JSON edits for production. Merges remixers into `artists[]`. Standalone: `node scripts/chart-featured-upsert.mjs --backfill-remixer-credits`. |
| `npm run db:chart:vinyl -- …` | YouTube archive picks from JSON (`chart-vinyl-upsert.mjs`). Always grouped by year on the site. |
| `npm run db:chart:backfill-new-releases` | Backfill **`chart_featured_tracks`** from historical 40 Breaks picks (`backfill-new-releases-from-40breaks.mjs`). |
| `npm run db:chart:artists -- [--all-published\|--week=\|…]` | Sync chart artist names → catalogue (Breakbeat style + starter profiles). See **Discovering artists & labels from charts**. |
| `npm run db:chart:artists:agent -- --bootstrap-min-freq=3 --bootstrap-only` | Agent-create artists with **≥ N** chart credits still missing from `data/artists/`. Editorial default **N=3**. |
| `npm run db:label:agent -- <slug> "Name"` | Create/enrich a **label** (JSON + Supabase). Chart discovery bar for new labels: **≥ 10** real-imprint appearances (never DistroKid/TuneCore). |

---

## Roadmap

- [x] Supabase-backed listings for artists, events, blog, labels, scenes, mixes (with static fallbacks when empty)
- [x] Per-entity `image_url` + shared card thumbnails and Storage bucket for hosted images
- [x] User auth + dashboard (favorites, sightings, saved content)
- [x] Artist updates via JSON + `npm run db:artist` (upsert by `slug`; Supabase REST API + service role)
- [x] Admin UI — `/[lang]/administrator`: CRUD for artists, labels, events, blog, scenes, mixes, history + image upload (requires `admin` on `profiles`)
- [x] Public reference listings — **large / compact / list** views for artists, labels, events, scenes, mixes (default **compact**; choice not persisted)
- [x] Global search (⌘K `CommandPalette` + `/api/search`: artists, tracks across all charts, mixes, events by lineup, labels, scenes, posts, organizations — see **Global search**)
- [ ] Richer SoundCloud/YouTube/Mixcloud embeds in mixes section
- [x] Dynamic sitemap (`src/app/sitemap.ts`, includes `/organizations/*`) + robots rules (`src/app/robots.ts`) for SEO basics
- [x] Google Analytics 4 (`@next/third-parties/google` + Consent Mode v2 + LCP-deferred `CookieBanner`)
- [x] Core Web Vitals pass (May 2026): lazy `DeckAudioProvider`, deferred fonts, Unbounded 900 preload, charts promo + cookie bar off critical path, home SEO for **breakbeat**
- [x] OG images per section (home / mixes / charts screenshots; **events = poster itself**; per-track overrides on charts, artists and labels — see *Open Graph images & social previews*)
- [ ] RSS feed for blog
- [ ] Newsletter subscription
- [ ] Community submissions (suggest artist, submit event)
- [ ] Dark mode toggle

---

## License

All rights reserved © 2026 Optimal Breaks. Made with breaks and noise from Murcia, Spain.
