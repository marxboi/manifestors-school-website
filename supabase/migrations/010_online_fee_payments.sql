-- =========================================================
-- MANIFESTORS SCHOOL
-- Online fee payments - Paystack foundation
-- =========================================================

CREATE TABLE IF NOT EXISTS public.online_payment_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  school_id uuid NOT NULL
    REFERENCES public.schools(id) ON DELETE CASCADE,

  student_id uuid NOT NULL
    REFERENCES public.students(id) ON DELETE CASCADE,

  session_id uuid NOT NULL
    REFERENCES public.academic_sessions(id) ON DELETE RESTRICT,

  parent_user_id uuid NOT NULL
    REFERENCES public.profiles(id) ON DELETE RESTRICT,

  reference text NOT NULL UNIQUE,

  amount_kobo bigint NOT NULL
    CHECK (amount_kobo > 0),

  currency text NOT NULL DEFAULT 'NGN'
    CHECK (currency = 'NGN'),

  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'success', 'failed', 'expired')),

  paystack_transaction_id text,

  authorization_url text,

  expires_at timestamptz NOT NULL
    DEFAULT (now() + interval '30 minutes'),

  paid_at timestamptz,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_online_attempts_parent
ON public.online_payment_attempts(parent_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_online_attempts_student
ON public.online_payment_attempts(student_id, session_id);

-- Prevent multiple simultaneous pending payments
-- for the same student and academic session.
CREATE UNIQUE INDEX IF NOT EXISTS
idx_one_pending_payment_per_student
ON public.online_payment_attempts(student_id, session_id)
WHERE status = 'pending';

-- Prevent duplicate online payment references.
CREATE UNIQUE INDEX IF NOT EXISTS
idx_unique_online_fee_payment_reference
ON public.fee_payments(reference)
WHERE method = 'online' AND reference IS NOT NULL;

-- Parents and ordinary authenticated users cannot directly
-- create or modify payment attempts.
ALTER TABLE public.online_payment_attempts
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.online_payment_attempts
FROM anon, authenticated;

GRANT ALL ON public.online_payment_attempts
TO service_role;


-- =========================================================
-- Secure payment finalization
-- Called only after server-side Paystack verification.
-- =========================================================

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
  total_due numeric(12,2);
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

  -- Idempotency: never record the same payment twice.
  IF payment_attempt.status = 'success' THEN
    RETURN;
  END IF;

  IF payment_attempt.status <> 'pending' THEN
    RAISE EXCEPTION 'Payment attempt is not pending';
  END IF;

  IF payment_attempt.expires_at < now() THEN
    UPDATE public.online_payment_attempts
    SET status = 'expired', updated_at = now()
    WHERE id = payment_attempt.id;

    RAISE EXCEPTION 'Payment attempt has expired';
  END IF;

  -- Recalculate the actual fee due for this student.
  SELECT COALESCE(SUM(fs.amount), 0)
  INTO total_due
  FROM public.fee_structures fs
  JOIN public.students st
    ON st.id = payment_attempt.student_id
   AND st.school_id = payment_attempt.school_id
  WHERE fs.school_id = payment_attempt.school_id
    AND fs.session_id = payment_attempt.session_id
    AND (
      fs.class_id IS NULL
      OR fs.class_id = st.class_id
    );

  SELECT COALESCE(SUM(fp.amount), 0)
  INTO total_paid
  FROM public.fee_payments fp
  WHERE fp.school_id = payment_attempt.school_id
    AND fp.student_id = payment_attempt.student_id
    AND fp.session_id = payment_attempt.session_id;

  -- Never accept an amount greater than the outstanding balance.
  IF payment_attempt.amount_kobo / 100.0 > total_due - total_paid THEN
    RAISE EXCEPTION 'Payment exceeds outstanding fee balance';
  END IF;

  INSERT INTO public.fee_payments (
    school_id,
    student_id,
    session_id,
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
    payment_attempt.amount_kobo / 100.0,
    'online',
    payment_attempt.reference,
    'Verified Paystack transaction: ' || p_transaction_id,
    CURRENT_DATE
  )
  ON CONFLICT (reference)
  WHERE method = 'online' AND reference IS NOT NULL
  DO NOTHING;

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