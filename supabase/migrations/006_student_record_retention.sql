-- Manifestors School: retain student history instead of hard-deleting student rows.
-- Apply AFTER migrations 001–005. Safe to re-run.

create or replace function public.prevent_student_hard_delete()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  raise exception
    'Student records cannot be permanently deleted. Change the student status to inactive, graduated or transferred instead.'
    using errcode = '23514';
end;
$$;

drop trigger if exists trg_prevent_student_hard_delete on public.students;
create trigger trg_prevent_student_hard_delete
  before delete on public.students
  for each row execute function public.prevent_student_hard_delete();
