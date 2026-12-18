CREATE OR REPLACE FUNCTION public.finalize_online_fee_payment(
  p_reference text,
  p_transaction_id text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  payment_attempt public.online_payment_attempts%ROWTYPE;
  fee_record public.fee_structures%ROWTYPE;
  total_paid numeric(12,2);
  payment_amount numeric(12,2);
  reconciliation_note text;
BEGIN
  SELECT *
  INTO payment_attempt
  FROM public.online_payment_attempts
  WHERE reference = p_reference
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment attempt not found';
  END IF;

  -- Idempotency: never record the same payment twice.
  IF payment_attempt.status = 'success' THEN
    RETURN;
  END IF;

  -- Only known payment states can be reconciled.
  IF payment_attempt.status NOT IN ('pending', 'expired', 'failed') THEN
    RAISE EXCEPTION 'Payment attempt cannot be reconciled';
  END IF;

  IF payment_attempt.structure_id IS NULL THEN
    RAISE EXCEPTION 'Payment is not linked to a fee structure';
  END IF;

  SELECT *
  INTO fee_record
  FROM public.fee_structures
  WHERE id = payment_attempt.structure_id
    AND school_id = payment_attempt.school_id
    AND session_id = payment_attempt.session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Fee structure not found';
  END IF;

  IF fee_record.class_id IS NOT NULL
     AND NOT EXISTS (
       SELECT 1
       FROM public.students
       WHERE id = payment_attempt.student_id
         AND school_id = payment_attempt.school_id
         AND class_id = fee_record.class_id
     )
  THEN
    RAISE EXCEPTION 'Fee does not apply to this student';
  END IF;

  payment_amount := payment_attempt.amount_kobo / 100.0;

  SELECT COALESCE(SUM(amount), 0)
  INTO total_paid
  FROM public.fee_payments
  WHERE school_id = payment_attempt.school_id
    AND student_id = payment_attempt.student_id
    AND structure_id = payment_attempt.structure_id;

  -- Never discard a payment that Paystack has independently confirmed.
  -- If the balance changed during checkout, record it and flag it for review.
  IF payment_amount > fee_record.amount - total_paid THEN
    reconciliation_note :=
      'Verified Paystack payment. ADMIN REVIEW REQUIRED: payment exceeds remaining fee balance. Transaction: '
      || p_transaction_id;
  ELSE
    reconciliation_note :=
      'Verified Paystack transaction: ' || p_transaction_id;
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
    paid_on
  )
  VALUES (
    payment_attempt.school_id,
    payment_attempt.student_id,
    payment_attempt.session_id,
    payment_attempt.structure_id,
    payment_amount,
    'online',
    payment_attempt.reference,
    reconciliation_note,
    CURRENT_DATE
  );

  UPDATE public.online_payment_attempts
  SET
    status = 'success',
    paystack_transaction_id = p_transaction_id,
    paid_at = now(),
    updated_at = now()
  WHERE id = payment_attempt.id;
END;
$$;

REVOKE ALL ON FUNCTION
  public.finalize_online_fee_payment(text, text)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.finalize_online_fee_payment(text, text)
TO service_role;