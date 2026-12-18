CREATE OR REPLACE FUNCTION public.record_manual_fee_payment(
  p_student_id uuid,
  p_session_id uuid,
  p_structure_id uuid,
  p_amount numeric,
  p_method text,
  p_paid_on date,
  p_reference text,
  p_note text,
  p_actor_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  fee_record public.fee_structures%ROWTYPE;
  student_record public.students%ROWTYPE;
  school_id_value uuid;
  total_paid numeric(12,2);
  new_payment_id uuid;
BEGIN
  -- Basic validation.
  IF p_amount IS NULL
     OR p_amount <= 0
     OR p_amount > 100000000
     OR p_amount <> ROUND(p_amount, 2)
  THEN
    RAISE EXCEPTION 'Invalid payment amount';
  END IF;

  IF p_method NOT IN ('cash', 'transfer', 'pos', 'other') THEN
    RAISE EXCEPTION 'Invalid manual payment method';
  END IF;

  IF p_paid_on IS NULL OR p_paid_on > CURRENT_DATE THEN
    RAISE EXCEPTION 'Invalid payment date';
  END IF;

  IF p_actor_id IS NULL
     OR p_student_id IS NULL
     OR p_session_id IS NULL
     OR p_structure_id IS NULL
  THEN
    RAISE EXCEPTION 'Required payment information is missing';
  END IF;

  IF LENGTH(COALESCE(p_reference, '')) > 100
     OR LENGTH(COALESCE(p_note, '')) > 300
  THEN
    RAISE EXCEPTION 'Payment reference or note is too long';
  END IF;

  -- Lock the fee structure first.
  -- This is the same lock used by online Paystack finalization.
  SELECT *
  INTO fee_record
  FROM public.fee_structures
  WHERE id = p_structure_id
    AND session_id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Fee structure not found for this session';
  END IF;

  school_id_value := fee_record.school_id;

  -- The actor must be an administrator of this school.
  IF NOT EXISTS (
    SELECT 1
    FROM public.school_memberships
    WHERE user_id = p_actor_id
      AND school_id = school_id_value
      AND role IN ('owner', 'admin')
  ) THEN
    RAISE EXCEPTION 'Not authorised to record payments for this school';
  END IF;

  -- Lock and validate the student.
  SELECT *
  INTO student_record
  FROM public.students
  WHERE id = p_student_id
    AND school_id = school_id_value
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Student not found in this school';
  END IF;

  -- Check whether this fee applies to the student's class.
  IF fee_record.class_id IS NOT NULL
     AND student_record.class_id IS DISTINCT FROM fee_record.class_id
  THEN
    RAISE EXCEPTION 'This fee does not apply to the selected student';
  END IF;

  -- Calculate payments already allocated to this exact fee.
  SELECT COALESCE(SUM(amount), 0)
  INTO total_paid
  FROM public.fee_payments
  WHERE school_id = school_id_value
    AND student_id = p_student_id
    AND session_id = p_session_id
    AND structure_id = p_structure_id;

  -- Never allow a manual payment to exceed the outstanding balance.
  IF p_amount > fee_record.amount - total_paid THEN
    RAISE EXCEPTION 'Payment exceeds the outstanding fee balance';
  END IF;

  INSERT INTO public.fee_payments (
    school_id,
    student_id,
    session_id,
    structure_id,
    amount,
    method,
    reference,
    note,
    paid_on,
    recorded_by
  )
  VALUES (
    school_id_value,
    p_student_id,
    p_session_id,
    p_structure_id,
    p_amount,
    p_method,
    NULLIF(BTRIM(p_reference), ''),
    NULLIF(BTRIM(p_note), ''),
    p_paid_on,
    p_actor_id
  )
  RETURNING id INTO new_payment_id;

  RETURN new_payment_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_manual_fee_payment(
  uuid, uuid, uuid, numeric, text, date, text, text, uuid
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.record_manual_fee_payment(
  uuid, uuid, uuid, numeric, text, date, text, text, uuid
) TO service_role;