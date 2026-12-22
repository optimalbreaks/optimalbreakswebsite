-- Liga de usuarios (22 dic 2026): ganador del mes.
-- Un ganador por mes. No se nombra solo al cerrar: Narciso lo confirma tras
-- mirar la tabla cerrada (casi siempre el primero). Hasta entonces la web dice
-- «por anunciar». Lo escribe `scripts/top-users-winner.mjs`.
--   · winner_user_id     → la cuenta (si se borra, queda el nombre).
--   · winner_name        → el nombre que sale en el registro de ganadores.
--   · winner_avatar_url  → la foto del registro (vacío = inicial).
--   · winner_named_at    → cuándo se nombró. Null = sin nombrar.

alter table public.user_league_months
  add column if not exists winner_user_id uuid references auth.users (id) on delete set null,
  add column if not exists winner_name text check (winner_name is null or char_length(winner_name) <= 80),
  add column if not exists winner_avatar_url text check (winner_avatar_url is null or char_length(winner_avatar_url) <= 600),
  add column if not exists winner_named_at timestamptz;

comment on table public.user_league_months is
  'Liga de usuarios: meses ya cerrados (YYYY-MM de Madrid) y su ganador, cuando se ha nombrado. Solo service role.';
