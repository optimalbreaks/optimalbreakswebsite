-- Reel de la fábrica para UN tema de New Releases / archivo de tienda (22 dic 2026).
-- Cuando una cuenta admin guarda (+) un tema, la cola de render del PC lo ve aquí al lado
-- (saved_chart_tracks), graba el reel G · Tema, lo sube a media/blog-reels/tema-<id>.mp4
-- y rellena reel_url. La R del tema baja ese MP4; si no lo hay, dibuja el del navegador.
-- tone    = lo que dice el vídeo del tema (soon · new · archive · full · none). Si ya no es
--           verdad (el adelanto salió), la web deja de servirlo.
-- redo_on = día en que hay que volver a grabarlo (el adelanto, el día que sale).
create table if not exists public.track_reels (
  track_id uuid primary key references public.chart_featured_tracks (id) on delete cascade,
  reel_status text,
  reel_url text,
  tone text,
  redo_on date,
  reel_updated_at timestamptz not null default now()
);

alter table public.track_reels enable row level security;
revoke all on table public.track_reels from anon, authenticated;

comment on table public.track_reels is
  'Reel vertical de la fábrica para un tema de chart_featured_tracks. Solo service role.';
comment on column public.track_reels.reel_status is
  'pedir · en_cola · hecho · fallo · omitido (sin audio que bajar, o el regalo)';
