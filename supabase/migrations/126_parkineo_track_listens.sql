-- Concurso Parkineo: para puntuar un tema hay que haberlo escuchado 30 segundos
-- (22 dic 2026, Narciso). Ese día 20 de las 90 notas que contaban venían de cuentas
-- que nunca le habían dado al play a ese tema: cincos sueltos a un solo tema y
-- medias estrellas a los rivales.
-- La regla vale desde ahora: las notas ya puestas se quedan y siguen contando.
-- Solo se exige al poner una nota nueva o al cambiarla; quitarla no lo pide.

create table if not exists public.parkineo_track_listens (
  user_id uuid not null references public.profiles(id) on delete cascade,
  track_id uuid not null references public.parkineo_tracks(id) on delete cascade,
  seconds integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, track_id)
);

alter table public.parkineo_track_listens enable row level security;
revoke all on table public.parkineo_track_listens from anon, authenticated;

comment on table public.parkineo_track_listens is
  'Segundos que una cuenta ha escuchado de un tema de Parkineo en la web. Una fila por cuenta y tema. Para puntuar en el concurso hacen falta 30. Solo service_role.';

-- Suma segundos. El navegador manda lo que ha sonado desde su último aviso; el servidor
-- no acepta más de lo que cabe en el reloj desde ese aviso (más 3 s de margen), ni más
-- de 12 en el primero, ni más de 35 de una vez. Devuelve el total.
create or replace function public.parkineo_add_listen(p_user uuid, p_track uuid, p_seconds integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_add integer := greatest(0, least(coalesce(p_seconds, 0), 35));
  v_total integer;
begin
  insert into public.parkineo_track_listens as l (user_id, track_id, seconds)
  values (p_user, p_track, least(v_add, 12))
  on conflict (user_id, track_id) do update
    set seconds = l.seconds
          + least(v_add, greatest(0, floor(extract(epoch from (now() - l.updated_at)))::integer + 3)),
        updated_at = now()
  returning l.seconds into v_total;
  return v_total;
end;
$$;

revoke all on function public.parkineo_add_listen(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.parkineo_add_listen(uuid, uuid, integer) to service_role;
