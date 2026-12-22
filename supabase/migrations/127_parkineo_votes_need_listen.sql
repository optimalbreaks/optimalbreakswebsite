-- Concurso Parkineo: el candado de los 30 segundos, en la propia tabla de notas
-- (22 dic 2026). Va aparte de la 126 para aplicarlo cuando la web ya cuenta segundos:
-- con el trigger puesto antes, nadie podría votar hasta el despliegue.
-- La nota nueva o cambiada pide los 30 segundos también si llega sin pasar por la API.
create or replace function public.parkineo_track_votes_need_listen()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and new.rating is not distinct from old.rating
     and new.track_id = old.track_id
     and new.user_id = old.user_id then
    return new;
  end if;
  if not exists (
    select 1
    from public.parkineo_track_listens l
    where l.user_id = new.user_id
      and l.track_id = new.track_id
      and l.seconds >= 30
  ) then
    raise exception 'parkineo_listen_required'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists parkineo_track_votes_need_listen on public.parkineo_track_votes;
create trigger parkineo_track_votes_need_listen
  before insert or update on public.parkineo_track_votes
  for each row
  execute function public.parkineo_track_votes_need_listen();
