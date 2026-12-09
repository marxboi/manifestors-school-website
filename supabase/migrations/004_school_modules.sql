-- Manifestors School: teachers, subjects, terms, attendance, results, fees, audit log.
-- Apply AFTER 001, 002 and 003. Safe to re-run.

-- ---------------------------------------------------------------- school profile
alter table public.schools
  add column if not exists address text,
  add column if not exists phone text,
  add column if not exists email text;

alter table public.schools drop constraint if exists schools_field_lengths;
alter table public.schools add constraint schools_field_lengths check (
  char_length(name) between 1 and 120
  and (motto is null or char_length(motto) <= 120)
  and (address is null or char_length(address) <= 300)
  and (phone is null or char_length(phone) <= 60)
  and (email is null or char_length(email) <= 254)
);

drop policy if exists "admins update school" on public.schools;
create policy "admins update school" on public.schools
  for update to authenticated
  using (public.has_school_role(id, array['owner','admin']))
  with check (public.has_school_role(id, array['owner','admin']));

-- ---------------------------------------------------------------- shared helpers
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create or replace function public.is_parent_of(target_student uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.parent_student_links p
    where p.student_id = target_student and p.parent_user_id = auth.uid()
  );
$$;

-- ---------------------------------------------------------------- sessions & terms
drop policy if exists "members read sessions" on public.academic_sessions;
create policy "members read sessions" on public.academic_sessions
  for select to authenticated using (public.is_school_member(school_id));

create unique index if not exists one_current_session_per_school
  on public.academic_sessions(school_id) where is_current;

create table if not exists public.terms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  name text not null check (name in ('First Term','Second Term','Third Term')),
  starts_on date,
  ends_on date,
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  unique (session_id, name),
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);
create unique index if not exists one_current_term_per_school
  on public.terms(school_id) where is_current;

-- ---------------------------------------------------------------- teachers & subjects
create table if not exists public.teachers (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  staff_number text,
  full_name text not null check (char_length(full_name) between 1 and 120),
  email text check (email is null or char_length(email) <= 254),
  phone text check (phone is null or char_length(phone) <= 30),
  status text not null default 'active' check (status in ('active','inactive')),
  created_at timestamptz not null default now(),
  unique (school_id, staff_number)
);
create unique index if not exists teachers_school_email_unique
  on public.teachers(school_id, lower(email)) where email is not null;
create index if not exists idx_teachers_user on public.teachers(user_id);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  code text check (code is null or char_length(code) <= 20),
  created_at timestamptz not null default now(),
  unique (school_id, name)
);

create table if not exists public.teacher_assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete cascade, -- null = class teacher (all subjects)
  created_at timestamptz not null default now(),
  unique nulls not distinct (teacher_id, class_id, subject_id)
);
create index if not exists idx_assignments_class on public.teacher_assignments(class_id);

create or replace function public.is_assigned_teacher(target_class uuid, target_subject uuid default null)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.teacher_assignments ta
    join public.teachers t on t.id = ta.teacher_id
    where t.user_id = auth.uid()
      and t.status = 'active'
      and ta.class_id = target_class
      and (target_subject is null or ta.subject_id is null or ta.subject_id = target_subject)
  );
$$;

-- ---------------------------------------------------------------- attendance
create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  attendance_date date not null,
  status text not null check (status in ('present','absent','late','excused')),
  marked_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, attendance_date)
);
create index if not exists idx_attendance_class_date on public.attendance_records(class_id, attendance_date);

-- ---------------------------------------------------------------- results
create table if not exists public.results (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  term_id uuid not null references public.terms(id) on delete cascade,
  ca_score numeric(5,2) check (ca_score is null or ca_score between 0 and 40),
  exam_score numeric(5,2) check (exam_score is null or exam_score between 0 and 60),
  total numeric(5,2) generated always as (coalesce(ca_score,0) + coalesce(exam_score,0)) stored,
  entered_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, subject_id, term_id)
);
create index if not exists idx_results_class_term on public.results(class_id, term_id);

-- ---------------------------------------------------------------- fees
create table if not exists public.fee_structures (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete restrict,
  term_id uuid references public.terms(id) on delete restrict,
  class_id uuid references public.classes(id) on delete cascade, -- null = every class
  name text not null check (char_length(name) between 1 and 100),
  amount numeric(12,2) not null check (amount >= 0 and amount <= 100000000),
  created_at timestamptz not null default now()
);

create table if not exists public.fee_payments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete restrict,
  structure_id uuid references public.fee_structures(id) on delete set null,
  amount numeric(12,2) not null check (amount > 0 and amount <= 100000000),
  method text not null default 'cash' check (method in ('cash','transfer','pos','online','other')),
  reference text check (reference is null or char_length(reference) <= 100),
  note text check (note is null or char_length(note) <= 300),
  paid_on date not null default current_date,
  recorded_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_payments_student on public.fee_payments(student_id, session_id);

-- ---------------------------------------------------------------- audit log
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  school_id uuid,
  table_name text not null,
  row_id uuid,
  action text not null,
  actor uuid default auth.uid(),
  changed_at timestamptz not null default now(),
  old_data jsonb,
  new_data jsonb
);
create index if not exists idx_audit_school_time on public.audit_log(school_id, changed_at desc);

create or replace function public.write_audit_log()
returns trigger language plpgsql security definer set search_path = public as $$
declare rec jsonb;
begin
  rec := to_jsonb(coalesce(new, old));
  insert into public.audit_log(school_id, table_name, row_id, action, old_data, new_data)
  values (
    (rec->>'school_id')::uuid, tg_table_name, (rec->>'id')::uuid, tg_op,
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

-- ---------------------------------------------------------------- integrity triggers
create or replace function public.check_record_consistency()
returns trigger language plpgsql set search_path = public as $$
declare stu record;
begin
  select school_id, class_id into stu from public.students where id = new.student_id;
  if stu.school_id is null or stu.school_id <> new.school_id then
    raise exception 'student does not belong to this school' using errcode = '23514';
  end if;
  if tg_table_name in ('attendance_records','results') then
    if tg_op = 'INSERT' and stu.class_id is distinct from new.class_id then
      raise exception 'student is not in this class' using errcode = '23514';
    end if;
    if not exists (select 1 from public.classes c where c.id = new.class_id and c.school_id = new.school_id) then
      raise exception 'class does not belong to this school' using errcode = '23514';
    end if;
  end if;
  if tg_table_name = 'results' then
    if not exists (select 1 from public.subjects s where s.id = new.subject_id and s.school_id = new.school_id)
       or not exists (select 1 from public.terms t where t.id = new.term_id and t.school_id = new.school_id) then
      raise exception 'subject or term does not belong to this school' using errcode = '23514';
    end if;
  end if;
  if tg_table_name = 'attendance_records' then
    if new.attendance_date > current_date then
      raise exception 'attendance cannot be recorded for a future date' using errcode = '23514';
    end if;
  end if;
  if tg_table_name = 'fee_payments' then
    if not exists (
      select 1 from public.academic_sessions s where s.id = new.session_id and s.school_id = new.school_id) then
      raise exception 'session does not belong to this school' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

create or replace function public.check_assignment_consistency()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from public.teachers t where t.id = new.teacher_id and t.school_id = new.school_id)
     or not exists (select 1 from public.classes c where c.id = new.class_id and c.school_id = new.school_id)
     or (new.subject_id is not null and not exists (
          select 1 from public.subjects s where s.id = new.subject_id and s.school_id = new.school_id)) then
    raise exception 'assignment references another school' using errcode = '23514';
  end if;
  return new;
end $$;

create or replace function public.check_fee_structure_consistency()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from public.academic_sessions s where s.id = new.session_id and s.school_id = new.school_id)
     or (new.term_id is not null and not exists (
          select 1 from public.terms t where t.id = new.term_id and t.school_id = new.school_id))
     or (new.class_id is not null and not exists (
          select 1 from public.classes c where c.id = new.class_id and c.school_id = new.school_id)) then
    raise exception 'fee structure references another school' using errcode = '23514';
  end if;
  return new;
end $$;

create or replace function public.check_term_consistency()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from public.academic_sessions s where s.id = new.session_id and s.school_id = new.school_id) then
    raise exception 'session belongs to another school' using errcode = '23514';
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  -- consistency checks
  foreach t in array array['attendance_records','results','fee_payments'] loop
    execute format('drop trigger if exists trg_%1$s_consistency on public.%1$s', t);
    execute format('create trigger trg_%1$s_consistency before insert or update on public.%1$s
                    for each row execute function public.check_record_consistency()', t);
  end loop;
  -- school_id immutability
  foreach t in array array['teachers','subjects','teacher_assignments','terms','attendance_records',
                           'results','fee_structures','fee_payments'] loop
    execute format('drop trigger if exists trg_%1$s_school_immutable on public.%1$s', t);
    execute format('create trigger trg_%1$s_school_immutable before update on public.%1$s
                    for each row execute function public.forbid_school_id_change()', t);
  end loop;
  -- audit trail on sensitive tables
  foreach t in array array['students','teachers','results','fee_payments','fee_structures','teacher_assignments'] loop
    execute format('drop trigger if exists trg_%1$s_audit on public.%1$s', t);
    execute format('create trigger trg_%1$s_audit after insert or update or delete on public.%1$s
                    for each row execute function public.write_audit_log()', t);
  end loop;
  -- updated_at
  foreach t in array array['attendance_records','results'] loop
    execute format('drop trigger if exists trg_%1$s_updated on public.%1$s', t);
    execute format('create trigger trg_%1$s_updated before update on public.%1$s
                    for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

drop trigger if exists trg_assignments_consistency on public.teacher_assignments;
create trigger trg_assignments_consistency before insert or update on public.teacher_assignments
  for each row execute function public.check_assignment_consistency();
drop trigger if exists trg_fee_structures_consistency on public.fee_structures;
create trigger trg_fee_structures_consistency before insert or update on public.fee_structures
  for each row execute function public.check_fee_structure_consistency();
drop trigger if exists trg_terms_consistency on public.terms;
create trigger trg_terms_consistency before insert or update on public.terms
  for each row execute function public.check_term_consistency();

-- ---------------------------------------------------------------- atomic "set current"
create or replace function public.set_current_session(target uuid)
returns void language plpgsql security invoker set search_path = public as $$
declare sid uuid;
begin
  select school_id into sid from public.academic_sessions where id = target;
  if sid is null then raise exception 'session not found' using errcode = '42501'; end if;
  update public.academic_sessions set is_current = false where school_id = sid and is_current and id <> target;
  update public.academic_sessions set is_current = true where id = target;
  update public.terms set is_current = false where school_id = sid and is_current and session_id <> target;
end $$;

create or replace function public.set_current_term(target uuid)
returns void language plpgsql security invoker set search_path = public as $$
declare sid uuid; sess uuid;
begin
  select school_id, session_id into sid, sess from public.terms where id = target;
  if sid is null then raise exception 'term not found' using errcode = '42501'; end if;
  update public.terms set is_current = false where school_id = sid and is_current and id <> target;
  update public.terms set is_current = true where id = target;
  perform public.set_current_session(sess);
end $$;

-- ---------------------------------------------------------------- row level security
alter table public.terms enable row level security;
alter table public.teachers enable row level security;
alter table public.subjects enable row level security;
alter table public.teacher_assignments enable row level security;
alter table public.attendance_records enable row level security;
alter table public.results enable row level security;
alter table public.fee_structures enable row level security;
alter table public.fee_payments enable row level security;
alter table public.audit_log enable row level security;

-- terms
drop policy if exists "members read terms" on public.terms;
create policy "members read terms" on public.terms
  for select to authenticated using (public.is_school_member(school_id));
drop policy if exists "admins manage terms" on public.terms;
create policy "admins manage terms" on public.terms
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','admin']))
  with check (public.has_school_role(school_id, array['owner','admin']));

-- teachers
drop policy if exists "admins manage teachers" on public.teachers;
create policy "admins manage teachers" on public.teachers
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','admin']))
  with check (public.has_school_role(school_id, array['owner','admin']));
drop policy if exists "teachers read own record" on public.teachers;
create policy "teachers read own record" on public.teachers
  for select to authenticated using (user_id = auth.uid());

-- subjects
drop policy if exists "members read subjects" on public.subjects;
create policy "members read subjects" on public.subjects
  for select to authenticated using (public.is_school_member(school_id));
drop policy if exists "admins manage subjects" on public.subjects;
create policy "admins manage subjects" on public.subjects
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','admin']))
  with check (public.has_school_role(school_id, array['owner','admin']));

-- assignments
drop policy if exists "admins manage assignments" on public.teacher_assignments;
create policy "admins manage assignments" on public.teacher_assignments
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','admin']))
  with check (public.has_school_role(school_id, array['owner','admin']));
drop policy if exists "teachers read own assignments" on public.teacher_assignments;
create policy "teachers read own assignments" on public.teacher_assignments
  for select to authenticated
  using (exists (select 1 from public.teachers t where t.id = teacher_id and t.user_id = auth.uid()));

-- students: teachers only see students in classes they are assigned to
drop policy if exists "staff read student records" on public.students;
drop policy if exists "teachers read assigned class students" on public.students;
create policy "teachers read assigned class students" on public.students
  for select to authenticated
  using (class_id is not null and public.is_assigned_teacher(class_id));

-- attendance
drop policy if exists "admins manage attendance" on public.attendance_records;
create policy "admins manage attendance" on public.attendance_records
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','admin']))
  with check (public.has_school_role(school_id, array['owner','admin']));
drop policy if exists "teachers read attendance" on public.attendance_records;
create policy "teachers read attendance" on public.attendance_records
  for select to authenticated using (public.is_assigned_teacher(class_id));
drop policy if exists "teachers insert attendance" on public.attendance_records;
create policy "teachers insert attendance" on public.attendance_records
  for insert to authenticated with check (public.is_assigned_teacher(class_id));
drop policy if exists "teachers update attendance" on public.attendance_records;
create policy "teachers update attendance" on public.attendance_records
  for update to authenticated
  using (public.is_assigned_teacher(class_id)) with check (public.is_assigned_teacher(class_id));
drop policy if exists "parents read child attendance" on public.attendance_records;
create policy "parents read child attendance" on public.attendance_records
  for select to authenticated using (public.is_parent_of(student_id));

-- results
drop policy if exists "admins manage results" on public.results;
create policy "admins manage results" on public.results
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','admin']))
  with check (public.has_school_role(school_id, array['owner','admin']));
drop policy if exists "teachers read results" on public.results;
create policy "teachers read results" on public.results
  for select to authenticated using (public.is_assigned_teacher(class_id, subject_id));
drop policy if exists "teachers insert results" on public.results;
create policy "teachers insert results" on public.results
  for insert to authenticated with check (public.is_assigned_teacher(class_id, subject_id));
drop policy if exists "teachers update results" on public.results;
create policy "teachers update results" on public.results
  for update to authenticated
  using (public.is_assigned_teacher(class_id, subject_id))
  with check (public.is_assigned_teacher(class_id, subject_id));
drop policy if exists "parents read child results" on public.results;
create policy "parents read child results" on public.results
  for select to authenticated using (public.is_parent_of(student_id));

-- fees: teachers never see financial data
drop policy if exists "admins manage fee structures" on public.fee_structures;
create policy "admins manage fee structures" on public.fee_structures
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','admin']))
  with check (public.has_school_role(school_id, array['owner','admin']));
drop policy if exists "parents read fee structures" on public.fee_structures;
create policy "parents read fee structures" on public.fee_structures
  for select to authenticated using (public.has_school_role(school_id, array['parent']));

drop policy if exists "admins manage payments" on public.fee_payments;
create policy "admins manage payments" on public.fee_payments
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','admin']))
  with check (public.has_school_role(school_id, array['owner','admin']));
drop policy if exists "parents read child payments" on public.fee_payments;
create policy "parents read child payments" on public.fee_payments
  for select to authenticated using (public.is_parent_of(student_id));

-- audit log: admins read only; nobody writes directly (the trigger is security definer)
drop policy if exists "admins read audit log" on public.audit_log;
create policy "admins read audit log" on public.audit_log
  for select to authenticated
  using (school_id is not null and public.has_school_role(school_id, array['owner','admin']));

-- admins may read profiles of people in their own school (teacher/parent names and emails)
drop policy if exists "admins read school profiles" on public.profiles;
create policy "admins read school profiles" on public.profiles
  for select to authenticated
  using (exists (
    select 1 from public.school_memberships sm
    where sm.user_id = profiles.id
      and public.has_school_role(sm.school_id, array['owner','admin'])
  ));

-- ---------------------------------------------------------------- grants
revoke all on public.terms, public.teachers, public.subjects, public.teacher_assignments,
  public.attendance_records, public.results, public.fee_structures, public.fee_payments,
  public.audit_log from anon;
revoke insert, update, delete on public.audit_log from authenticated;
revoke all on function public.is_parent_of(uuid) from public, anon;
revoke all on function public.is_assigned_teacher(uuid, uuid) from public, anon;
grant execute on function public.is_parent_of(uuid) to authenticated;
grant execute on function public.is_assigned_teacher(uuid, uuid) to authenticated;
grant execute on function public.set_current_session(uuid) to authenticated;
grant execute on function public.set_current_term(uuid) to authenticated;
