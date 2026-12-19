-- Concurso Parkineo: votos cualificados (19 dic 2026).
-- Un voto normal vale 1 punto. Optimal Breaks, Godino, Samay Records
-- y Frequency Fusion valen 5. La tabla pública enseña el desglose.
-- Los asientos de sello nacen vacíos: esas cuentas aún no están en la web.

create table if not exists public.parkineo_contest_jury (
  seat text primary key check (seat in ('optimal', 'godino', 'samay', 'frequency')),
  user_id uuid unique references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.parkineo_contest_jury (seat, user_id)
values
  ('optimal', '68c6457d-3141-4e13-a2be-73fdd76631de'),
  ('godino', 'ede4fc4f-12b4-4924-bab5-3835a0c741fb'),
  ('samay', null),
  ('frequency', null)
on conflict (seat) do nothing;

alter table public.parkineo_contest_jury enable row level security;

revoke all on table public.parkineo_contest_jury from anon, authenticated;

comment on table public.parkineo_contest_jury is
  'Cuentas cualificadas del concurso de Parkineo. Su voto vale 5 puntos. Solo service role.';
