-- 014: Fee payment allocation audit

create table if not exists public.fee_payment_allocation_audit (
  id uuid primary key default gen_random_uuid(),

  school_id uuid not null,
  payment_id uuid not null
    references public.fee_payments(id) on delete restrict,

  old_structure_id uuid,
  new_structure_id uuid not null
    references public.fee_structures(id) on delete restrict,

  changed_by uuid not null,
  reason text not null,

  created_at timestamptz not null default now()
);

create index if not exists
  idx_fee_payment_allocation_audit_payment
on public.fee_payment_allocation_audit(payment_id);

create index if not exists
  idx_fee_payment_allocation_audit_school
on public.fee_payment_allocation_audit(school_id);

alter table public.fee_payment_allocation_audit
enable row level security;

revoke all on public.fee_payment_allocation_audit
from anon, authenticated;

grant all on public.fee_payment_allocation_audit
to service_role;