-- Concurso Parkineo: quien tiene un tema en la lista no vota (21 dic 2026, Narciso).
-- Ni su propio tema ni el de los demás, y sus notas no cuentan. El jurado sí vota,
-- aunque compita. Las notas que ya hubiera de concursantes se quedan guardadas:
-- el recuento las salta.

create or replace function public.parkineo_track_votes_no_contestant()
returns trigger
language plpgsql
as $$
begin
  if exists (
    select 1
    from public.parkineo_tracks t
    where t.user_id = new.user_id
      and t.status = 'published'
      and t.contest_phase is not null
  ) and not exists (
    select 1
    from public.parkineo_contest_jury j
    where j.user_id = new.user_id
  ) then
    raise exception 'parkineo_contestant_vote'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists parkineo_track_votes_no_contestant on public.parkineo_track_votes;
create trigger parkineo_track_votes_no_contestant
  before insert or update on public.parkineo_track_votes
  for each row
  execute function public.parkineo_track_votes_no_contestant();

drop policy if exists parkineo_track_votes_own_insert on public.parkineo_track_votes;
create policy parkineo_track_votes_own_insert
  on public.parkineo_track_votes
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.parkineo_tracks t
      where t.id = track_id
        and t.status = 'published'
        and t.user_id <> (select auth.uid())
    )
    and (
      exists (select 1 from public.parkineo_contest_jury j where j.user_id = (select auth.uid()))
      or not exists (
        select 1 from public.parkineo_tracks c
        where c.user_id = (select auth.uid())
          and c.status = 'published'
          and c.contest_phase is not null
      )
    )
  );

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
    and (
      exists (select 1 from public.parkineo_contest_jury j where j.user_id = (select auth.uid()))
      or not exists (
        select 1 from public.parkineo_tracks c
        where c.user_id = (select auth.uid())
          and c.status = 'published'
          and c.contest_phase is not null
      )
    )
  );

comment on table public.parkineo_track_votes is
  'Nota de un tema de Parkineo. Un usuario, una fila. Quien tiene un tema publicado en el concurso no vota, salvo el jurado, y sus notas no cuentan. El recuento sale en /parkineo/concurso y no entra en el Top 100.';
