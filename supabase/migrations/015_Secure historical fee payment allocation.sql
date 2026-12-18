-- 015: Secure historical fee payment allocation

create or replace function public.allocate_historical_fee_payment(
  p_payment_id uuid,
  p_structure_id uuid,
  p_actor_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.fee_payments%rowtype;
  v_structure public.fee_structures%rowtype;
  v_student public.students%rowtype;
  v_already_paid numeric(12,2);
  v_remaining numeric(12,2);
  v_reason text;
begin
  v_reason := trim(coalesce(p_reason, ''));

  if p_actor_id is null then
    raise exception 'Administrator identity is required.';
  end if;

  if length(v_reason) < 5 or length(v_reason) > 500 then
    raise exception 'Provide an allocation reason between 5 and 500 characters.';
  end if;

  -- Verify that the actor is an administrator or owner.
  if not exists (
    select 1
    from public.school_memberships sm
    where sm.user_id = p_actor_id
      and sm.role in ('owner', 'admin')
  ) then
    raise exception 'Not authorized to allocate payments.';
  end if;

  -- Lock the historical payment.
  select *
  into v_payment
  from public.fee_payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'Payment record not found.';
  end if;

  if v_payment.method = 'online' then
    raise exception 'Verified online payments cannot use historical allocation.';
  end if;

  if v_payment.structure_id is not null then
    raise exception 'This payment has already been allocated.';
  end if;

  -- Confirm the administrator belongs to this payment's school.
  if not exists (
    select 1
    from public.school_memberships sm
    where sm.user_id = p_actor_id
      and sm.school_id = v_payment.school_id
      and sm.role in ('owner', 'admin')
  ) then
    raise exception 'You cannot allocate payments belonging to another school.';
  end if;

  -- Lock and validate the selected fee structure.
  select *
  into v_structure
  from public.fee_structures
  where id = p_structure_id
    and school_id = v_payment.school_id
    and session_id = v_payment.session_id
  for update;

  if not found then
    raise exception 'The selected fee structure is invalid.';
  end if;

  -- Validate the student.
  select *
  into v_student
  from public.students
  where id = v_payment.student_id
    and school_id = v_payment.school_id
  for update;

  if not found then
    raise exception 'Student record not found.';
  end if;

  if v_structure.class_id is not null
     and v_structure.class_id is distinct from v_student.class_id then
    raise exception 'This fee structure does not apply to the student.';
  end if;

  -- Prevent allocation beyond the fee's outstanding balance.
  select coalesce(sum(fp.amount), 0)
  into v_already_paid
  from public.fee_payments fp
  where fp.school_id = v_payment.school_id
    and fp.student_id = v_payment.student_id
    and fp.session_id = v_payment.session_id
    and fp.structure_id = p_structure_id;

  v_remaining := v_structure.amount - v_already_paid;

  if v_payment.amount > v_remaining then
    raise exception 'Allocation exceeds the remaining fee balance.';
  end if;

  -- Record the allocation history.
  insert into public.fee_payment_allocation_audit (
    school_id,
    payment_id,
    old_structure_id,
    new_structure_id,
    changed_by,
    reason
  )
  values (
    v_payment.school_id,
    v_payment.id,
    null,
    p_structure_id,
    p_actor_id,
    v_reason
  );

  -- Allocate the historical payment.
  update public.fee_payments
  set structure_id = p_structure_id
  where id = v_payment.id
    and school_id = v_payment.school_id
    and structure_id is null;

  if not found then
    raise exception 'Payment allocation could not be completed.';
  end if;

  return jsonb_build_object(
    'success', true,
    'payment_id', v_payment.id,
    'structure_id', p_structure_id
  );
end;
$$;

revoke all on function public.allocate_historical_fee_payment(
  uuid, uuid, uuid, text
) from public, anon, authenticated;

grant execute on function public.allocate_historical_fee_payment(
  uuid, uuid, uuid, text
) to service_role;