# Manifestors School administrator account setup

The `/admin` route now requires a signed-in Supabase Auth user with an `owner` or
`admin` membership in exactly one school. Creating an Auth user alone does not grant
administrator access.

## 1. Create the account

Create your own user under Supabase Dashboard → Authentication → Users. Confirm the
email address. Do not share the password or any API secret.

## 2. Provision the school membership

In SQL Editor, replace `YOUR_ADMIN_EMAIL` with the exact email used for the Auth user,
review the school name, and run this script. It creates the school only if a school
with that exact name does not already exist, creates/updates the matching profile,
and assigns the account the `admin` role.

```sql
do $$
declare
  admin_email text := 'YOUR_ADMIN_EMAIL';
  target_user_id uuid;
  target_school_id uuid;
begin
  select id into target_user_id
  from auth.users
  where lower(email) = lower(admin_email)
  limit 1;

  if target_user_id is null then
    raise exception 'No Supabase Auth user found for %', admin_email;
  end if;

  select id into target_school_id
  from public.schools
  where lower(name) = lower('Manifestors School')
  order by created_at
  limit 1;

  if target_school_id is null then
    insert into public.schools (name, motto)
    values ('Manifestors School', 'TOTAL EXCELLENCE')
    returning id into target_school_id;
  end if;

  insert into public.profiles (id, full_name, email)
  select target_user_id,
         coalesce(nullif(raw_user_meta_data->>'full_name', ''), 'School Administrator'),
         email
  from auth.users
  where id = target_user_id
  on conflict (id) do update
    set email = excluded.email;

  insert into public.school_memberships (school_id, user_id, role)
  values (target_school_id, target_user_id, 'admin')
  on conflict (school_id, user_id) do update
    set role = 'admin';
end $$;
```

## Admin handover

Keep the current admin in place until the school admin has an Auth account, is
assigned the `admin` role using the steps above, and has successfully signed in.
Then remove only the departing account's membership; do not delete its Auth user
or profile.

After replacing both email placeholders below, run this script in Supabase SQL
Editor. It refuses to remove the departing admin unless the school admin already
has access to the same school and another admin will remain.

```sql
do $$
declare
  departing_admin_email text := 'CURRENT_ADMIN_EMAIL';
  school_admin_email text := 'SCHOOL_ADMIN_EMAIL';
  target_school_id uuid;
  departing_user_id uuid;
  school_admin_user_id uuid;
begin
  select id into target_school_id
  from public.schools
  where lower(name) = lower('Manifestors School')
  order by created_at
  limit 1;

  select id into departing_user_id
  from auth.users
  where lower(email) = lower(departing_admin_email)
  limit 1;

  select id into school_admin_user_id
  from auth.users
  where lower(email) = lower(school_admin_email)
  limit 1;

  if target_school_id is null
    or departing_user_id is null
    or school_admin_user_id is null
    or departing_user_id = school_admin_user_id then
    raise exception 'Check the school and both Auth user emails before proceeding.';
  end if;

  if not exists (
    select 1 from public.school_memberships
    where school_id = target_school_id
      and user_id = school_admin_user_id
      and role in ('owner', 'admin')
  ) then
    raise exception 'The school admin does not yet have admin access.';
  end if;

  delete from public.school_memberships
  where school_id = target_school_id
    and user_id = departing_user_id
    and role in ('owner', 'admin');

  if not exists (
    select 1 from public.school_memberships
    where school_id = target_school_id
      and role in ('owner', 'admin')
  ) then
    raise exception 'Refusing to leave the school without an administrator.';
  end if;
end $$;
```

## 3. Apply migration

Apply `supabase/migrations/002_admin_provisioning_and_student_rls.sql` in Supabase SQL
Editor. Review the SQL before applying it to a live database.

## 4. Test

Sign in at `/admin/login`, then open `/admin`. The route must redirect users without an
`owner` or `admin` membership back to login. Student reads and writes are additionally
governed by the database RLS policies.
