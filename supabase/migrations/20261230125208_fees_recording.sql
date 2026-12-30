-- The accountant manages bills too, not only management.
create policy bills_insert_finance on public.bills for insert to authenticated with check (private.is_finance(school_id));
create policy bills_update_finance on public.bills for update to authenticated using (private.is_finance(school_id)) with check (private.is_finance(school_id));
create policy bills_delete_finance on public.bills for delete to authenticated using (private.is_finance(school_id));

-- Records one payment, what it pays for, and its receipt, all together or not at all.
-- It runs as the signed-in person, so the usual rules still decide who may record money.
create function public.record_payment(p_school uuid, p_student uuid, p_amount numeric, p_method public.pay_method, p_reference text, p_note text, p_paid_at timestamptz, p_allocations jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_payment uuid;
  v_no int;
  v_sum numeric;
begin
  select coalesce(sum((a ->> 'amount')::numeric), 0) into v_sum from jsonb_array_elements(p_allocations) a;
  if v_sum <> p_amount then
    raise exception 'The amounts for each bill must add up to the payment.';
  end if;
  -- One receipt number at a time per school, so two accountants never get the same number.
  perform pg_advisory_xact_lock(hashtextextended(p_school::text, 0));
  insert into public.payments (school_id, student_id, amount, method, status, reference, note, recorded_by, paid_at)
  values (p_school, p_student, p_amount, p_method, 'success', nullif(p_reference, ''), nullif(p_note, ''), (select auth.uid()), coalesce(p_paid_at, now()))
  returning id into v_payment;
  insert into public.payment_allocations (payment_id, bill_id, school_id, amount)
  select v_payment, (a ->> 'bill_id')::uuid, p_school, (a ->> 'amount')::numeric from jsonb_array_elements(p_allocations) a;
  select coalesce(max(nullif(regexp_replace(number, '\D', '', 'g'), '')::int), 0) + 1 into v_no from public.receipts where school_id = p_school;
  insert into public.receipts (school_id, payment_id, number) values (p_school, v_payment, 'RCP-' || lpad(v_no::text, 4, '0'));
  return v_payment;
end $$;
revoke all on function public.record_payment(uuid, uuid, numeric, public.pay_method, text, text, timestamptz, jsonb) from public, anon;
grant execute on function public.record_payment(uuid, uuid, numeric, public.pay_method, text, text, timestamptz, jsonb) to authenticated;
