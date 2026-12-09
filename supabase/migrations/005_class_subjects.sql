-- Manifestors School: class-to-subject curriculum mapping.
-- Apply AFTER migrations 001, 002, 003 and 004.
-- Safe to re-run.

create table if not exists public.class_subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete restrict,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint class_subjects_school_class_subject_unique
    unique (school_id, class_id, subject_id)
);

create index if not exists idx_class_subjects_class
  on public.class_subjects(school_id, class_id);
create index if not exists idx_class_subjects_subject
  on public.class_subjects(school_id, subject_id);

alter table public.class_subjects enable row level security;

drop policy if exists "members read class subjects" on public.class_subjects;
create policy "members read class subjects"
  on public.class_subjects
  for select to authenticated
  using (public.is_school_member(school_id));

drop policy if exists "admins manage class subjects" on public.class_subjects;
create policy "admins manage class subjects"
  on public.class_subjects
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','admin']))
  with check (public.has_school_role(school_id, array['owner','admin']));

-- Prevent a class/subject pair from combining records from different schools.
create or replace function public.check_class_subject_consistency()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.classes c
    where c.id = new.class_id and c.school_id = new.school_id
  ) or not exists (
    select 1 from public.subjects s
    where s.id = new.subject_id and s.school_id = new.school_id
  ) then
    raise exception 'class and subject must belong to this school'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_class_subject_consistency on public.class_subjects;
create trigger trg_class_subject_consistency
  before insert or update on public.class_subjects
  for each row execute function public.check_class_subject_consistency();

-- A subject may only be assigned to a teacher for a class where it is offered.
create or replace function public.check_teacher_assignment_subject()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.subject_id is not null and not exists (
    select 1
    from public.class_subjects cs
    where cs.school_id = new.school_id
      and cs.class_id = new.class_id
      and cs.subject_id = new.subject_id
  ) then
    raise exception 'subject is not assigned to this class'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_teacher_assignment_subject on public.teacher_assignments;
create trigger trg_teacher_assignment_subject
  before insert or update on public.teacher_assignments
  for each row execute function public.check_teacher_assignment_subject();

-- Results must also use a subject offered to the student's selected class.
create or replace function public.check_result_class_subject()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public.class_subjects cs
    where cs.school_id = new.school_id
      and cs.class_id = new.class_id
      and cs.subject_id = new.subject_id
  ) then
    raise exception 'subject is not assigned to this class'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_result_class_subject on public.results;
create trigger trg_result_class_subject
  before insert or update on public.results
  for each row execute function public.check_result_class_subject();

-- Preserve academic history: deleting a subject must not cascade-delete results
-- or teacher assignments. Remove those references deliberately first.
alter table public.teacher_assignments
  drop constraint if exists teacher_assignments_subject_id_fkey;
alter table public.teacher_assignments
  add constraint teacher_assignments_subject_id_fkey
  foreign key (subject_id) references public.subjects(id) on delete restrict;

alter table public.results
  drop constraint if exists results_subject_id_fkey;
alter table public.results
  add constraint results_subject_id_fkey
  foreign key (subject_id) references public.subjects(id) on delete restrict;

-- Keep mappings in place while a teacher assignment or result depends on them.
-- NOT VALID preserves any legacy rows that predate this migration, while enforcing
-- the relationship for new writes and preventing deletion of referenced mappings.
alter table public.teacher_assignments
  drop constraint if exists teacher_assignments_class_subject_fkey;
alter table public.teacher_assignments
  add constraint teacher_assignments_class_subject_fkey
  foreign key (school_id, class_id, subject_id)
  references public.class_subjects(school_id, class_id, subject_id)
  on delete restrict
  not valid;

alter table public.results
  drop constraint if exists results_class_subject_fkey;
alter table public.results
  add constraint results_class_subject_fkey
  foreign key (school_id, class_id, subject_id)
  references public.class_subjects(school_id, class_id, subject_id)
  on delete restrict
  not valid;
