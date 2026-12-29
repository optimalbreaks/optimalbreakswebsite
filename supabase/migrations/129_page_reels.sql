-- Reel de la fábrica de una página fija de la web (29 dic 2026). Primera: `concurso`
-- (/parkineo/concurso, «así va el concurso»). No es un artículo ni un día: su estado se apunta aquí.
-- El admin lo pide con el botón FÁBRICA (reel_status = pedir); la cola de render del PC lo graba
-- con la foto de ese momento, lo sube a media/blog-reels/<slug>.mp4 y rellena reel_url.
create table if not exists public.page_reels (
  slug text primary key,
  reel_status text,
  reel_url text,
  reel_updated_at timestamptz not null default now()
);

alter table public.page_reels enable row level security;
revoke all on table public.page_reels from anon, authenticated;

comment on table public.page_reels is
  'Reel vertical de la fábrica para una página fija (concurso…). Solo service role.';
comment on column public.page_reels.reel_status is
  'pedir · en_cola · hecho · fallo';
