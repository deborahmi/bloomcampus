-- Which staff member an accepted application became, so it is not added twice.
alter table public.applications add column enrolled_staff_id uuid references public.staff (id) on delete set null;
-- The owner's prices per student per term. Null means the standard prices.
alter table public.platform_settings add column rates jsonb;
