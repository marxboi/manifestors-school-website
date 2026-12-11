-- Teacher portal access is disabled for now. Keep staff records and assignments
-- intact for administrator use, but revoke teacher-specific data access.
drop policy if exists "teachers read own record" on public.teachers;
drop policy if exists "teachers read own assignments" on public.teacher_assignments;
drop policy if exists "teachers read assigned class students" on public.students;
drop policy if exists "teachers read attendance" on public.attendance_records;
drop policy if exists "teachers insert attendance" on public.attendance_records;
drop policy if exists "teachers update attendance" on public.attendance_records;
drop policy if exists "teachers read results" on public.results;
drop policy if exists "teachers insert results" on public.results;
drop policy if exists "teachers update results" on public.results;

revoke execute on function public.is_assigned_teacher(uuid, uuid) from authenticated;
