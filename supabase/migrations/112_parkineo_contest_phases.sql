-- Concurso de productores amateurs (19 dic 2026).
-- Fases 20 → 10 → 5 → 2. Un tema nuevo por fase. El recuento de votos
-- se pinta en /parkineo/concurso. Las fechas de cada fase las anuncia
-- el admin: no hay cierre fijo.

alter table public.parkineo_tracks
  add column if not exists contest_phase smallint;

-- Los temas ya publicados antes del 17 dic también entran en la fase 1:
-- si no, desaparecen del tablero. Un productor puede tener más de uno
-- de esa época; el índice único solo se crea si no hay duplicados.
update public.parkineo_tracks
set contest_phase = 1
where contest_phase is null
  and status in ('pending', 'published');

alter table public.parkineo_tracks
  drop constraint if exists parkineo_tracks_contest_phase_check;
alter table public.parkineo_tracks
  add constraint parkineo_tracks_contest_phase_check
  check (contest_phase is null or contest_phase between 1 and 4);

create index if not exists parkineo_tracks_contest_phase_idx
  on public.parkineo_tracks (contest_phase, status, published_at desc)
  where contest_phase is not null;

-- Un tema vivo por cuenta y fase. Si ya hay duplicados (p. ej. dos temas
-- publicados de la misma cuenta antes de esta regla), el índice no se crea
-- y la API sigue siendo el corte.
do $$
begin
  if not exists (
    select 1
    from public.parkineo_tracks
    where contest_phase is not null
      and status in ('pending', 'published')
    group by user_id, contest_phase
    having count(*) > 1
  ) then
    create unique index if not exists parkineo_tracks_one_live_per_user_phase
      on public.parkineo_tracks (user_id, contest_phase)
      where contest_phase is not null
        and status in ('pending', 'published');
  end if;
end $$;

comment on column public.parkineo_tracks.contest_phase is
  'Fase del concurso en la que se mandó el tema (1 entrada, 2 top 20, 3 top 10, 4 final). Nulo = anterior al concurso.';

create table if not exists public.parkineo_contest_state (
  id smallint primary key default 1 check (id = 1),
  phase smallint not null default 1 check (phase between 1 and 4),
  submissions_open boolean not null default true,
  voting_open boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.parkineo_contest_state (id, phase, submissions_open, voting_open)
values (1, 1, true, true)
on conflict (id) do nothing;

alter table public.parkineo_contest_state enable row level security;

drop policy if exists parkineo_contest_state_read on public.parkineo_contest_state;
create policy parkineo_contest_state_read
  on public.parkineo_contest_state
  for select
  to anon, authenticated
  using (true);

grant select on table public.parkineo_contest_state to anon, authenticated;
revoke insert, update, delete on table public.parkineo_contest_state from anon, authenticated;

comment on table public.parkineo_contest_state is
  'Fase viva del concurso de Parkineo. Lectura pública. Escritura solo service role.';

create table if not exists public.parkineo_contest_advances (
  user_id uuid not null references public.profiles(id) on delete cascade,
  phase smallint not null check (phase between 2 and 4),
  created_at timestamptz not null default now(),
  primary key (user_id, phase)
);

alter table public.parkineo_contest_advances enable row level security;

revoke all on table public.parkineo_contest_advances from anon, authenticated;

comment on table public.parkineo_contest_advances is
  'Cuentas que pasan a la fase siguiente. Solo service role: no se lee en la web pública.';
