-- Manifestors School: initial database foundation.
-- Review this migration before applying it to a live school database.
create extension if not exists pgcrypto;

create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  motto text,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text,
  created_at timestamptz not null default now()
);

create table if not exists public.school_memberships (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner','admin','teacher','parent')),
  created_at timestamptz not null default now(),
  unique (school_id,user_id)
);

create table if not exists public.academic_sessions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null,
  starts_on date,
  ends_on date,
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  unique (school_id,name)
);

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null,
  section text,
  created_at timestamptz not null default now(),
  unique (school_id,name)
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  admission_number text not null,
  first_name text not null,
  last_name text not null,
  other_names text,
  class_id uuid references public.classes(id) on delete set null,
  date_of_birth date,
  status text not null default 'active'
    check (status in ('active','inactive','graduated','transferred')),
  created_at timestamptz not null default now(),
  unique (school_id,admission_number)
);

create table if not exists public.parent_student_links (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  parent_user_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  relationship text,
  created_at timestamptz not null default now(),
  unique (parent_user_id,student_id)
);

create index if not exists idx_memberships_user on public.school_memberships(user_id);
create index if not exists idx_students_school on public.students(school_id);
create index if not exists idx_students_class on public.students(class_id);
create index if not exists idx_parent_links_parent on public.parent_student_links(parent_user_id);

-- SECURITY DEFINER helpers avoid recursive membership-policy evaluation.
create or replace function public.is_school_member(target_school uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select exists (
    select 1 from public.school_memberships sm
    where sm.school_id=target_school and sm.user_id=auth.uid()
  );
$$;

create or replace function public.has_school_role(target_school uuid, allowed_roles text[])
returns boolean language sql stable security definer set search_path=public as $$
  select exists (
    select 1 from public.school_memberships sm
    where sm.school_id=target_school
      and sm.user_id=auth.uid()
      and sm.role=any(allowed_roles)
  );
$$;

alter table public.schools enable row level security;
alter table public.profiles enable row level security;
alter table public.school_memberships enable row level security;
alter table public.academic_sessions enable row level security;
alter table public.classes enable row level security;
alter table public.students enable row level security;
alter table public.parent_student_links enable row level security;

create policy "members read own school" on public.schools
  for select using (public.is_school_member(id));

create policy "users read own profile" on public.profiles
  for select using (id=auth.uid());

create policy "users update own profile" on public.profiles
  for update using (id=auth.uid()) with check (id=auth.uid());

create policy "members read memberships" on public.school_memberships
  for select using (public.is_school_member(school_id));

create policy "admins manage sessions" on public.academic_sessions
  for all using (public.has_school_role(school_id,array['owner','admin']))
  with check (public.has_school_role(school_id,array['owner','admin']));

create policy "members read classes" on public.classes
  for select using (public.is_school_member(school_id));

create policy "admins manage classes" on public.classes
  for all using (public.has_school_role(school_id,array['owner','admin']))
  with check (public.has_school_role(school_id,array['owner','admin']));

create policy "staff read student records" on public.students
  for select using (public.has_school_role(school_id,array['owner','admin','teacher']));

create policy "parents read linked students" on public.students
  for select using (
    exists (
      select 1 from public.parent_student_links p
      where p.student_id=students.id and p.parent_user_id=auth.uid()
    )
  );

create policy "admins manage student records" on public.students
  for all using (public.has_school_role(school_id,array['owner','admin']))
  with check (public.has_school_role(school_id,array['owner','admin']));

create policy "parents read own links" on public.parent_student_links
  for select using (parent_user_id=auth.uid());

create policy "admins manage parent links" on public.parent_student_links
  for all using (public.has_school_role(school_id,array['owner','admin']))
  with check (public.has_school_role(school_id,array['owner','admin']));

-- This is a starter schema, not a production-complete school system.
-- Before real student data is entered, add teacher class-level scoping,
-- verified parent onboarding, audit logs, tested role provisioning and a
-- security review. Never expose the Supabase service-role key in browser code.
