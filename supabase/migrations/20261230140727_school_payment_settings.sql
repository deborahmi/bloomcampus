-- Each school collects fees into its own accounts.
-- The bank account is shown to that school's people (parents need it to make a transfer).
create table public.school_pay_settings (
  school_id uuid primary key references public.schools (id) on delete cascade,
  bank_name text not null default '', account_number text not null default '', account_name text not null default ''
);
-- The school's own Paystack secret key. No signed-in person can read it: only the server can.
create table public.school_secrets (
  school_id uuid primary key references public.schools (id) on delete cascade,
  paystack_secret text,
  updated_at timestamptz not null default now()
);
alter table public.school_pay_settings enable row level security;
alter table public.school_secrets enable row level security;
revoke all on public.school_pay_settings, public.school_secrets from anon, authenticated;
grant select, insert, update on public.school_pay_settings to authenticated;
grant select, insert, update, delete on public.school_pay_settings, public.school_secrets to service_role;
create policy school_pay_settings_read on public.school_pay_settings for select to authenticated using ((select private.is_member(school_id)));
create policy school_pay_settings_insert on public.school_pay_settings for insert to authenticated with check ((select private.is_admin(school_id)));
create policy school_pay_settings_update on public.school_pay_settings for update to authenticated using ((select private.is_admin(school_id))) with check ((select private.is_admin(school_id)));

-- Confirms a payment that was waiting (a parent's bank transfer, or an online payment) and gives it a receipt.
-- It runs as whoever calls it, so only the school's admin or accountant, or the server, can confirm.
create function public.confirm_payment(p_payment uuid) returns text
language plpgsql security invoker set search_path = '' as $$
declare
  v_school uuid;
  v_no int;
  v_number text;
begin
  update public.payments set status = 'success' where id = p_payment and status = 'pending_review' returning school_id into v_school;
  if v_school is null then
    select number into v_number from public.receipts where payment_id = p_payment;
    return v_number;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_school::text, 0));
  select coalesce(max(nullif(regexp_replace(number, '\D', '', 'g'), '')::int), 0) + 1 into v_no from public.receipts where school_id = v_school;
  v_number := 'RCP-' || lpad(v_no::text, 4, '0');
  insert into public.receipts (school_id, payment_id, number) values (v_school, p_payment, v_number);
  return v_number;
end $$;
revoke all on function public.confirm_payment(uuid) from public, anon;
grant execute on function public.confirm_payment(uuid) to authenticated, service_role;
