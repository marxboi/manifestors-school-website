alter table public.students
  add column if not exists department text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'students_department_check'
      and conrelid = 'public.students'::regclass
  ) then
    alter table public.students
      add constraint students_department_check
      check (department is null or department in ('Science', 'Arts', 'Commercial'));
  end if;
end $$;
