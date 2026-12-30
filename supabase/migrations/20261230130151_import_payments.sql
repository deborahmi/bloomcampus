-- Brings in fees already paid before the school joined (opening balances), all rows together or none.
-- Each row becomes a normal payment with its own receipt, through the same checks as a payment typed by hand.
create function public.import_payments(p_school uuid, p_rows jsonb) returns int
language plpgsql security invoker set search_path = '' as $$
declare
  r jsonb;
  n int := 0;
begin
  for r in select * from jsonb_array_elements(p_rows) loop
    perform public.record_payment(p_school, (r ->> 'student_id')::uuid, (r ->> 'amount')::numeric, (r ->> 'method')::public.pay_method,
      'Brought forward', 'Brought in from earlier records', (r ->> 'paid_at')::timestamptz, r -> 'allocations');
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.import_payments(uuid, jsonb) from public, anon;
grant execute on function public.import_payments(uuid, jsonb) to authenticated;
