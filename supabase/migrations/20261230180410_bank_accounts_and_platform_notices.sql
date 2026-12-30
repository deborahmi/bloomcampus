-- A school can keep several bank accounts (school fees, PTA, excursion and so on). One of them is the main account.
create table public.school_bank_accounts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  label text not null check (btrim(label) <> ''),
  bank_name text not null check (btrim(bank_name) <> ''),
  account_number text not null check (account_number ~ '^[0-9]{10}$'),
  account_name text not null check (btrim(account_name) <> ''),
  is_main boolean not null default false,
  created_at timestamptz not null default now(),
  unique (school_id, id)
);
create unique index school_bank_accounts_main_idx on public.school_bank_accounts (school_id) where is_main;
create unique index school_bank_accounts_label_idx on public.school_bank_accounts (school_id, lower(label));

-- The single account each school had becomes its main account.
insert into public.school_bank_accounts (school_id, label, bank_name, account_number, account_name, is_main)
select school_id, 'School fees', bank_name, account_number, account_name, true from public.school_pay_settings
where account_number ~ '^[0-9]{10}$' and btrim(bank_name) <> '' and btrim(account_name) <> '';

alter table public.school_bank_accounts enable row level security;
revoke all on public.school_bank_accounts from anon, authenticated;
grant select, insert, update, delete on public.school_bank_accounts to authenticated, service_role;
create policy school_bank_accounts_read on public.school_bank_accounts for select to authenticated using ((select private.is_member(school_id)));
create policy school_bank_accounts_insert on public.school_bank_accounts for insert to authenticated with check ((select private.is_admin(school_id)));
create policy school_bank_accounts_update on public.school_bank_accounts for update to authenticated using ((select private.is_admin(school_id))) with check ((select private.is_admin(school_id)));
create policy school_bank_accounts_delete on public.school_bank_accounts for delete to authenticated using ((select private.is_admin(school_id)));

-- A bill can be paid into one particular account; with none chosen it goes to the main account.
-- A transfer a parent reports says which account the money was sent to.
alter table public.bills add column account_id uuid,
  add constraint bills_account_fk foreign key (school_id, account_id) references public.school_bank_accounts (school_id, id) on delete set null (account_id);
alter table public.payments add column account_id uuid,
  add constraint payments_account_fk foreign key (school_id, account_id) references public.school_bank_accounts (school_id, id) on delete set null (account_id);
create index bills_account_idx on public.bills (school_id, account_id) where account_id is not null;
create index payments_account_idx on public.payments (school_id, account_id) where account_id is not null;

-- Makes one account the school's main account. Runs as the caller, so only the school admin can.
create function public.set_main_account(p_account uuid) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  v_school uuid;
begin
  select school_id into v_school from public.school_bank_accounts where id = p_account;
  if v_school is null then return false; end if;
  update public.school_bank_accounts set is_main = false where school_id = v_school and is_main and id <> p_account;
  update public.school_bank_accounts set is_main = true where id = p_account;
  return found;
end $$;
revoke all on function public.set_main_account(uuid) from public, anon;
grant execute on function public.set_main_account(uuid) to authenticated, service_role;

-- Notices from Bloom Campus itself to schools: to every school or to chosen ones,
-- and to everyone in them, to staff only, or to school admins only.
create table public.platform_notices (
  id uuid primary key default gen_random_uuid(),
  title text not null check (btrim(title) <> ''),
  body text not null check (btrim(body) <> ''),
  audience text not null default 'everyone' check (audience in ('everyone', 'staff', 'admins')),
  school_ids uuid[],           -- null means every school
  expires_on date,
  created_at timestamptz not null default now()
);

create function private.sees_platform_notice(p_schools uuid[], p_audience text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m join public.schools s on s.id = m.school_id
    where m.user_id = (select auth.uid()) and m.status = 'active' and s.status = 'active'
      and (p_schools is null or m.school_id = any (p_schools))
      and (p_audience = 'everyone' or (p_audience = 'staff' and m.role <> 'student') or (p_audience = 'admins' and m.role = 'admin'))
  );
$$;
revoke all on function private.sees_platform_notice(uuid[], text) from public, anon;
grant execute on function private.sees_platform_notice(uuid[], text) to authenticated, service_role;

alter table public.platform_notices enable row level security;
revoke all on public.platform_notices from anon, authenticated;
grant select, insert, update, delete on public.platform_notices to authenticated, service_role;
create policy platform_notices_read on public.platform_notices for select to authenticated
  using ((select private.is_owner()) or (select private.sees_platform_notice(school_ids, audience)));
create policy platform_notices_insert on public.platform_notices for insert to authenticated with check ((select private.is_owner()));
create policy platform_notices_update on public.platform_notices for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy platform_notices_delete on public.platform_notices for delete to authenticated using ((select private.is_owner()));
