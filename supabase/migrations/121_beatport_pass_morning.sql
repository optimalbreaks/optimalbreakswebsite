-- Pases de Beatport más tempr (21 dic 2026, Narciso):
--   Breaks + enlaces del chat: 9:00 Madrid
--   Fichas de los 140: 9:30 Madrid
-- Antes: 12:05 y 13:00. Motivo: tener el día listo a la hora del gimnasio.
-- UTC: 9:00 = 7:00 verano / 8:00 invierno; 9:30 = 7:30 verano / 8:30 invierno.
-- El otro horario del par (verano/invierno) ve el pase del día hecho y no escribe fila.

do $$
declare
  r record;
begin
  for r in
    select jobid from cron.job
    where jobname in (
      'beatport-daily-kick-summer',
      'beatport-daily-kick-winter',
      'beatport-artists-kick-summer',
      'beatport-artists-kick-winter'
    )
  loop
    perform cron.unschedule(r.jobid);
  end loop;
end $$;

select cron.schedule(
  'beatport-daily-kick-summer',
  '0 7 * * *',
  $$select private.kick_beatport_daily()$$
);

select cron.schedule(
  'beatport-daily-kick-winter',
  '0 8 * * *',
  $$select private.kick_beatport_daily()$$
);

select cron.schedule(
  'beatport-artists-kick-summer',
  '30 7 * * *',
  $$select private.kick_beatport_artists()$$
);

select cron.schedule(
  'beatport-artists-kick-winter',
  '30 8 * * *',
  $$select private.kick_beatport_artists()$$
);

comment on column public.chart_import_runs.scope is
  'breaks = listado de las 9:00; artists = fichas de los 140 a las 9:30; full = las dos (a mano). Null = pase anterior a esta columna.';
