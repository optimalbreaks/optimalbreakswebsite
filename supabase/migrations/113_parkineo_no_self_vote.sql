-- Concurso Parkineo: nadie vota su propio tema (19 dic 2026).
-- El único voto que había en la fase 1 era el de Artem Sky a *Be Another Color*.

delete from public.parkineo_track_votes v
using public.parkineo_tracks t
where v.track_id = t.id
  and v.user_id = t.user_id;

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
  );

create or replace function public.parkineo_track_votes_no_self()
returns trigger
language plpgsql
as $$
begin
  if exists (
    select 1
    from public.parkineo_tracks t
    where t.id = new.track_id
      and t.user_id = new.user_id
  ) then
    raise exception 'parkineo_self_vote'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists parkineo_track_votes_no_self on public.parkineo_track_votes;
create trigger parkineo_track_votes_no_self
  before insert on public.parkineo_track_votes
  for each row
  execute function public.parkineo_track_votes_no_self();

comment on table public.parkineo_track_votes is
  'Marca de un tema de Parkineo. Un usuario, una fila. No se vota el propio tema. El recuento sale en /parkineo/concurso y no entra en el Top 100.';
