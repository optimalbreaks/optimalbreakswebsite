-- Concurso Parkineo: entra Dirty Kitchen Rave como tercer sello y Jan-B como juez
-- (19 dic 2026). Dos asientos nuevos en el jurado. Jan-B se vincula a la cuenta que
-- tiene reclamada su ficha de artista (/artists/jan-b, claim aprobado el 22 oct 2026).
-- El asiento de Dirty Kitchen Rave nace vacío: el admin lo vincula por email.

alter table public.parkineo_contest_jury
  drop constraint if exists parkineo_contest_jury_seat_check;

alter table public.parkineo_contest_jury
  add constraint parkineo_contest_jury_seat_check
  check (seat in ('optimal', 'godino', 'janb', 'samay', 'frequency', 'dkr'));

insert into public.parkineo_contest_jury (seat, user_id)
values
  ('janb', (select id from public.profiles where id = '8cdb799f-f4e5-4590-98fc-64016ae96e26')),
  ('dkr', null)
on conflict (seat) do nothing;

comment on table public.parkineo_contest_jury is
  'Cuentas cualificadas del concurso de Parkineo: su nota suma entera. Solo service role.';
