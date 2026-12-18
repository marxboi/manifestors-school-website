insert into public.terms (school_id, session_id, name)
select
  sessions.school_id,
  sessions.id,
  standard_terms.name
from public.academic_sessions as sessions
cross join (
  values ('First Term'), ('Second Term'), ('Third Term')
) as standard_terms(name)
on conflict (session_id, name) do nothing;

create or replace function public.create_standard_terms_for_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.terms (school_id, session_id, name)
  values
    (new.school_id, new.id, 'First Term'),
    (new.school_id, new.id, 'Second Term'),
    (new.school_id, new.id, 'Third Term')
  on conflict (session_id, name) do nothing;

  return new;
end;
$$;

drop trigger if exists trg_create_standard_terms_for_session
  on public.academic_sessions;
create trigger trg_create_standard_terms_for_session
after insert on public.academic_sessions
for each row execute function public.create_standard_terms_for_session();
