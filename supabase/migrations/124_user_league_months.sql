-- Liga de usuarios (22 dic 2026): cierre mensual.
-- La clasificación Top Users pasa de «últimos 30 días» a mes natural de Madrid.
-- Al acabar el mes se guarda la tabla final tal como quedó, para poder dar los
-- premios del mes sin que un «+» quitado después cambie el resultado.
--   · user_league_months   → un mes cerrado (cuándo y con cuántas cuentas).
--   · user_league_results  → puesto, media y las 7 notas de cada cuenta ese mes.
-- Escribe solo el servidor (service role). anon/authenticated no ven nada.
-- Los puntos no se borran de ningún sitio: cada mes se calcula con sus días.

create table if not exists public.user_league_months (
  month text primary key check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  total_users integer not null default 0 check (total_users >= 0),
  closed_at timestamptz not null default now()
);

create table if not exists public.user_league_results (
  month text not null check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  rank integer not null check (rank >= 1),
  total numeric(4, 2) not null check (total between 0 and 10),
  scores jsonb not null,
  created_at timestamptz not null default now(),
  primary key (month, user_id)
);
create index if not exists user_league_results_month_rank_idx
  on public.user_league_results (month, rank);

alter table public.user_league_months enable row level security;
alter table public.user_league_results enable row level security;
revoke all on table public.user_league_months from anon, authenticated;
revoke all on table public.user_league_results from anon, authenticated;

comment on table public.user_league_months is
  'Liga de usuarios: meses ya cerrados (YYYY-MM de Madrid). Solo service role.';
comment on table public.user_league_results is
  'Liga de usuarios: clasificación final de cada mes cerrado (puesto, media y las 7 notas por cuenta). Solo service role.';
