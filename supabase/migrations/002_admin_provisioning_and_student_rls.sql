-- Manifestors School: administrator provisioning and student policy hardening.
-- Apply only after reviewing the target school and admin Auth user.
-- This migration does not create an administrator or grant a role automatically.

create index if not exists idx_memberships_school_user_role
  on public.school_memberships(school_id, user_id, role);

create index if not exists idx_students_school_created
  on public.students(school_id, created_at desc);

-- Ensure only school owners/admins can insert, update or delete student records.
-- Existing policies are retained; PostgreSQL combines permissive policies with OR.
drop policy if exists "admins manage student records" on public.students;
create policy "school admins manage student records"
  on public.students
  for all
  to authenticated
  using (public.has_school_role(school_id, array['owner','admin']))
  with check (public.has_school_role(school_id, array['owner','admin']));

-- Parents can only read students explicitly linked to their own account.
drop policy if exists "parents read linked students" on public.students;
create policy "parents read only linked students"
  on public.students
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.parent_student_links psl
      where psl.student_id = students.id
        and psl.school_id = students.school_id
        and psl.parent_user_id = auth.uid()
    )
  );

-- Membership records remain non-self-service. Do not add client-side INSERT/UPDATE
-- policies for school_memberships; role provisioning must be performed by a trusted
-- school owner/platform administrator through a controlled server-side process.
