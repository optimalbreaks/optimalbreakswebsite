-- Reel de la fábrica para el artículo del día (22 dic 2026).
-- El artículo del día no es una fila de blog_posts: su reel se apunta aquí.
-- El admin lo pide desde el artículo (reel_status = pedir); la cola de render del PC
-- lo graba (molde E · Súper), lo sube a media/blog-reels/dia-<día>.mp4 y rellena reel_url.
-- picks_key = la selección con la que se grabó: si cambia, la web avisa de que hay que rehacerlo.
create table if not exists public.day_reels (
  day date primary key,
  reel_status text,
  reel_url text,
  picks_key text,
  reel_updated_at timestamptz not null default now()
);

alter table public.day_reels enable row level security;
revoke all on table public.day_reels from anon, authenticated;

comment on table public.day_reels is
  'Reel vertical de la fábrica para /topreleases/dia/<día>. Solo service role.';
comment on column public.day_reels.reel_status is
  'pedir · en_cola · hecho · fallo';
