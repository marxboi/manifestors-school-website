-- Allow administrators to delete an erroneous student row only when no
-- attendance, results, or fee-payment history would be lost.
create or replace function public.prevent_student_hard_delete()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if exists (
    select 1 from public.attendance_records where student_id = old.id
  ) or exists (
    select 1 from public.results where student_id = old.id
  ) or exists (
    select 1 from public.fee_payments where student_id = old.id
  ) then
    raise exception
      'Student records with attendance, results, or fee-payment history cannot be permanently deleted. Change the student status instead.'
      using errcode = '23514';
  end if;

  return old;
end;
$$;
