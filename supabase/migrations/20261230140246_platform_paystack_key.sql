-- Bloom Campus's own Paystack secret key, entered by the owner in the owner portal.
-- No signed-in person can read this table, not even the owner's browser: only the server can.
create table public.platform_secrets (
  id boolean primary key default true check (id),
  paystack_secret text,
  updated_at timestamptz not null default now()
);
insert into public.platform_secrets (id) values (true);
alter table public.platform_secrets enable row level security;
revoke all on public.platform_secrets from anon, authenticated;
grant select, insert, update on public.platform_secrets to service_role;
