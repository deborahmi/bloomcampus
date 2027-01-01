-- The owner's own wording for the landing page. Null means the original wording.
alter table public.platform_settings add column content jsonb;
