-- Link each online payment attempt to a specific fee structure.

ALTER TABLE public.online_payment_attempts
ADD COLUMN IF NOT EXISTS structure_id uuid
REFERENCES public.fee_structures(id) ON DELETE RESTRICT;

-- Allow separate pending attempts for different fee structures.
DROP INDEX IF EXISTS public.idx_one_pending_payment_per_student;

CREATE UNIQUE INDEX IF NOT EXISTS
idx_one_pending_payment_per_fee
ON public.online_payment_attempts(student_id, structure_id)
WHERE status = 'pending';

-- Replace the finalization function with fee-specific accounting.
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
BEGIN

  SELECT *
  INTO payment_attempt
  FROM public.online_payment_attempts
  WHERE reference = p_reference
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment attempt not found';
  END IF;

  IF payment_attempt.status = 'success' THEN
    RETURN;
  END IF;

  IF payment_attempt.status <> 'pending' THEN
    RAISE EXCEPTION 'Payment attempt is not pending';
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

  -- Ensure the fee applies to this student.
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

  SELECT COALESCE(SUM(amount), 0)
  INTO total_paid
  FROM public.fee_payments
  WHERE school_id = payment_attempt.school_id
    AND student_id = payment_attempt.student_id
    AND structure_id = payment_attempt.structure_id;

  IF payment_attempt.amount_kobo / 100.0 >
     fee_record.amount - total_paid
  THEN
    RAISE EXCEPTION 'Payment exceeds outstanding fee balance';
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
    payment_attempt.amount_kobo / 100.0,
    'online',
    payment_attempt.reference,
    'Verified Paystack transaction: ' || p_transaction_id,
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