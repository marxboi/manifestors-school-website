-- Manifestors School: security hardening.
-- Review, then apply in Supabase SQL Editor. Safe to run more than once.

-- 1. Helper functions: callable only by signed-in users, never anonymously.
revoke all on function public.is_school_member(uuid) from public, anon;
revoke all on function public.has_school_role(uuid, text[]) from public, anon;
grant execute on function public.is_school_member(uuid) to authenticated;
grant execute on function public.has_school_role(uuid, text[]) to authenticated;

-- 2. Anonymous visitors get no table access at all (RLS already blocks them; this is a second lock).
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;

-- 3. Memberships: a member sees their own row; owners/admins see everyone in their school.
--    Previously ANY member (including parents) could list every member and role.
drop policy if exists "members read memberships" on public.school_memberships;
drop policy if exists "read own or admin-visible memberships" on public.school_memberships;
create policy "read own or admin-visible memberships"
  on public.school_memberships
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.has_school_role(school_id, array['owner','admin'])
  );

-- 4. Profiles: users may update their own name only, never their id.
drop policy if exists "users update own profile" on public.profiles;
create policy "users update own profile"
  on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- 5. Data-quality constraints so bad input cannot be stored even if the UI is bypassed.
alter table public.students
  drop constraint if exists students_field_lengths,
  add constraint students_field_lengths check (
    char_length(admission_number) between 1 and 40
    and char_length(first_name) between 1 and 80
    and char_length(last_name) between 1 and 80
    and (other_names is null or char_length(other_names) <= 120)
    and (date_of_birth is null or (date_of_birth <= current_date and date_of_birth > date '1990-01-01'))
  );

alter table public.classes
  drop constraint if exists classes_field_lengths,
  add constraint classes_field_lengths check (
    char_length(name) between 1 and 80
    and (section is null or char_length(section) <= 80)
  );

-- 6. A student may only be placed in a class of the SAME school.
create or replace function public.enforce_student_class_school()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if new.class_id is not null and not exists (
    select 1 from public.classes c
    where c.id = new.class_id and c.school_id = new.school_id
  ) then
    raise exception 'class does not belong to this school' using errcode = '23514';
  end if;
  return new;
end $$;

drop trigger if exists trg_student_class_school on public.students;
create trigger trg_student_class_school
  before insert or update of class_id, school_id on public.students
  for each row execute function public.enforce_student_class_school();

-- 7. school_id is immutable once a row exists (stops moving records between schools).
create or replace function public.forbid_school_id_change()
returns trigger language plpgsql as $$
begin
  if new.school_id is distinct from old.school_id then
    raise exception 'school_id cannot be changed' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists trg_students_school_immutable on public.students;
create trigger trg_students_school_immutable
  before update on public.students
  for each row execute function public.forbid_school_id_change();

drop trigger if exists trg_classes_school_immutable on public.classes;
create trigger trg_classes_school_immutable
  before update on public.classes
  for each row execute function public.forbid_school_id_change();

-- 8. Reminder (dashboard settings, not SQL): in Supabase > Authentication, turn OFF public
--    sign-ups, require email confirmation, set minimum password length to 12+, enable
--    leaked-password protection and MFA for admin accounts.
