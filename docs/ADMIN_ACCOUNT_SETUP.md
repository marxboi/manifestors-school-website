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

## 3. Apply migration

Apply `supabase/migrations/002_admin_provisioning_and_student_rls.sql` in Supabase SQL
Editor. Review the SQL before applying it to a live database.

## 4. Test

Sign in at `/admin/login`, then open `/admin`. The route must redirect users without an
`owner` or `admin` membership back to login. Student reads and writes are additionally
governed by the database RLS policies.
