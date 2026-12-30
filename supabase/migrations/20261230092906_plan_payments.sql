-- What a school pays Bloom Campus for its plan: per student, per term, by Paystack or bank transfer.
create table public.plan_payments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  term_id uuid not null,
  students int not null check (students > 0),
  rate numeric(14, 2) not null check (rate >= 0),
  amount numeric(14, 2) not null check (amount >= 0),
  method text not null check (method in ('paystack', 'transfer')),
  status text not null default 'pending' check (status in ('pending', 'paid', 'rejected')),
  reference text not null unique,
  depositor text, depositor_bank text, paid_on date,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  foreign key (school_id, term_id) references public.terms (school_id, id)
);
create index plan_payments_school_idx on public.plan_payments (school_id, created_at desc);
create index plan_payments_term_idx on public.plan_payments (term_id);

-- One row of Bloom Campus settings, such as the bank account schools transfer to.
create table public.platform_settings (
  id boolean primary key default true check (id),
  bank_details text not null default ''
);
insert into public.platform_settings (id) values (true);

alter table public.plan_payments enable row level security;
alter table public.platform_settings enable row level security;

-- Signed-in people may only read. Every change goes through the server, which checks who is asking
-- and works out the amount itself, so a school can never mark its own payment as paid.
revoke all on public.plan_payments, public.platform_settings from anon, authenticated;
grant select on public.plan_payments, public.platform_settings to authenticated;
grant select, insert, update, delete on public.plan_payments, public.platform_settings to service_role;

create policy plan_payments_read on public.plan_payments for select to authenticated using ((select private.is_admin(school_id)));
create policy platform_settings_read on public.platform_settings for select to authenticated using (true);
