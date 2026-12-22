-- Liga de usuarios (22 dic 2026): datos que faltaban para tres columnas.
-- Solo se guardan; todavía no se enseña nada (docs/VOTOS_GAMIFICACION.md).
--   · user_active_days  → fidelidad: qué días de Madrid entra la cuenta.
--   · user_listen_days  → tiempo: segundos escuchados por cuenta y día.
--   · share_events      → compartir: una fila por cuenta, día, tipo y destino.
-- Escribe solo el servidor (service role). anon/authenticated no ven nada.
-- No se toca track_play_events: alimenta el Top 100.

create table if not exists public.user_active_days (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
create index if not exists user_active_days_day_idx on public.user_active_days (day);

create table if not exists public.user_listen_days (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  seconds integer not null default 0 check (seconds between 0 and 86400),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
create index if not exists user_listen_days_day_idx on public.user_listen_days (day);

create table if not exists public.share_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  kind text not null check (char_length(kind) between 1 and 20),
  target text not null check (char_length(target) between 1 and 300),
  created_at timestamptz not null default now(),
  unique (user_id, day, kind, target)
);
create index if not exists share_events_day_idx on public.share_events (day);

alter table public.user_active_days enable row level security;
alter table public.user_listen_days enable row level security;
alter table public.share_events enable row level security;
revoke all on table public.user_active_days from anon, authenticated;
revoke all on table public.user_listen_days from anon, authenticated;
revoke all on table public.share_events from anon, authenticated;

comment on table public.user_active_days is
  'Liga de usuarios: un día de Madrid por cuenta en que abrió la web con sesión. Solo service role.';
comment on table public.user_listen_days is
  'Liga de usuarios: segundos de audio escuchados por cuenta y día de Madrid (previews y MP3 propios; sin YouTube ni SoundCloud). Solo service role.';
comment on table public.share_events is
  'Liga de usuarios: botón de compartir pulsado. Una fila por cuenta, día, tipo y destino: repetir el mismo no suma. Solo service role.';

-- Suma segundos al día de la cuenta. Dos topes para que un script no infle el total:
-- 120 s por envío (el navegador manda cada ~60 s) y, si ya hay fila, no más que el
-- tiempo de reloj pasado desde el envío anterior (+15 s de margen).
create or replace function public.add_user_listen_seconds(p_user uuid, p_day date, p_seconds integer)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.user_listen_days as t (user_id, day, seconds, updated_at)
  values (p_user, p_day, least(greatest(p_seconds, 0), 120), now())
  on conflict (user_id, day) do update
    set seconds = least(
          86400,
          t.seconds + least(excluded.seconds, ceil(extract(epoch from now() - t.updated_at))::integer + 15)
        ),
        updated_at = now();
$$;

revoke all on function public.add_user_listen_seconds(uuid, date, integer) from public, anon, authenticated;
grant execute on function public.add_user_listen_seconds(uuid, date, integer) to service_role;

-- Retención: 400 días (da para comparar un año). pg_cron ya está activo (migración 090).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'user-league-retention';
    perform cron.schedule(
      'user-league-retention',
      '23 4 * * *',
      $cron$
        delete from public.user_active_days where day < current_date - 400;
        delete from public.user_listen_days where day < current_date - 400;
        delete from public.share_events where day < current_date - 400;
      $cron$
    );
  end if;
end $$;
