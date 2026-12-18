-- Manifestors School
-- Protect verified online payments from authenticated manual changes.

-- Remove unnecessary elevated table privileges from authenticated users.
-- RLS does not protect against TRUNCATE.
revoke truncate, references, trigger
on public.fee_payments
from authenticated;

-- Protect online payments from authenticated users.
-- Only trusted server-side service-role operations can modify them.
create or replace function public.protect_online_fee_payments()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- Authenticated users cannot create records claiming to be online payments.
  if tg_op = 'INSERT' then
    if auth.role() = 'authenticated' and new.method = 'online' then
      raise exception 'Online payments must be verified through the payment gateway.';
    end if;

    return new;
  end if;

  -- Authenticated users cannot modify or delete verified online payments.
  if old.method = 'online' and auth.role() = 'authenticated' then
    raise exception 'Verified online payments cannot be manually modified or deleted.';
  end if;

  -- Authenticated users cannot convert another payment into an online payment.
  if tg_op = 'UPDATE' then
    if auth.role() = 'authenticated' and new.method = 'online' then
      raise exception 'Online payments must be verified through the payment gateway.';
    end if;

    return new;
  end if;

  return old;
end;
$$;

drop trigger if exists protect_online_fee_payments
on public.fee_payments;

create trigger protect_online_fee_payments
before insert or update or delete
on public.fee_payments
for each row
execute function public.protect_online_fee_payments();