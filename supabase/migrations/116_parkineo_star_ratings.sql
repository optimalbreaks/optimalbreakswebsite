-- Concurso Parkineo: el voto pasa a estrellas de media en media (19 dic 2026).
-- 0,5 a 5. Un usuario, una nota por tema. Las marcas que ya hubiera quedan en 5.

alter table public.parkineo_track_votes
  add column if not exists rating numeric(2,1);

update public.parkineo_track_votes
set rating = 5
where rating is null;

alter table public.parkineo_track_votes
  alter column rating set default 5,
  alter column rating set not null;

alter table public.parkineo_track_votes
  drop constraint if exists parkineo_track_votes_rating_check;

alter table public.parkineo_track_votes
  add constraint parkineo_track_votes_rating_check
  check (rating in (0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5));

drop trigger if exists parkineo_track_votes_no_self on public.parkineo_track_votes;
create trigger parkineo_track_votes_no_self
  before insert or update on public.parkineo_track_votes
  for each row
  execute function public.parkineo_track_votes_no_self();

drop policy if exists parkineo_track_votes_own_update on public.parkineo_track_votes;
create policy parkineo_track_votes_own_update
  on public.parkineo_track_votes
  for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.parkineo_tracks t
      where t.id = track_id
        and t.status = 'published'
        and t.user_id <> (select auth.uid())
    )
  );

grant update on table public.parkineo_track_votes to authenticated;

comment on column public.parkineo_track_votes.rating is
  'Nota de 0,5 a 5, de media en media. El público entra en la media; el jurado suma su nota entera.';

comment on table public.parkineo_track_votes is
  'Nota de un tema de Parkineo. Un usuario, una fila. No se vota el propio tema. El recuento sale en /parkineo/concurso y no entra en el Top 100.';
