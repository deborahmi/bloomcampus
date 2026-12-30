-- A bank account is kept as three separate fields everywhere: bank name, account number, account name.
alter table public.platform_settings add column bank_name text not null default '', add column account_number text not null default '', add column account_name text not null default '';
alter table public.staff_pay add column bank_name text, add column account_number text, add column account_name text;
