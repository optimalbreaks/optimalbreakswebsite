-- Fase final del concurso (19 dic 2026): de 5 quedan 2 con sello,
-- y luego hay primero y segundo. Las fases pasan de 1–4 a 1–5.

alter table public.parkineo_tracks
  drop constraint if exists parkineo_tracks_contest_phase_check;
alter table public.parkineo_tracks
  add constraint parkineo_tracks_contest_phase_check
  check (contest_phase is null or contest_phase between 1 and 5);

comment on column public.parkineo_tracks.contest_phase is
  'Fase del concurso (1 entrada, 2 top 20, 3 top 10, 4 top 5, 5 final). Nulo = fuera de fase.';

alter table public.parkineo_contest_state
  drop constraint if exists parkineo_contest_state_phase_check;
alter table public.parkineo_contest_state
  add constraint parkineo_contest_state_phase_check
  check (phase between 1 and 5);

alter table public.parkineo_contest_advances
  drop constraint if exists parkineo_contest_advances_phase_check;
alter table public.parkineo_contest_advances
  add constraint parkineo_contest_advances_phase_check
  check (phase between 2 and 5);
