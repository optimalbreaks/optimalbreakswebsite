-- Aviso al productor cuando su tema entra en una fase del concurso.
do $$
declare
  cname text;
begin
  select con.conname into cname
  from pg_constraint con
  join pg_class rel on rel.oid = con.conrelid
  join pg_namespace nsp on nsp.oid = rel.relnamespace
  where nsp.nspname = 'public'
    and rel.relname = 'mail_dispatches'
    and con.contype = 'c'
    and pg_get_constraintdef(con.oid) like '%kind%';
  if cname is not null then
    execute format('alter table public.mail_dispatches drop constraint %I', cname);
  end if;
end $$;

alter table public.mail_dispatches
  add constraint mail_dispatches_kind_check
  check (kind in ('claim_approved', 'booking_new', 'parkineo_published', 'parkineo_contest'));
