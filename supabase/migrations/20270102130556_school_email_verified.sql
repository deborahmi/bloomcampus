-- When the person who registered a school proved the email address is theirs, by typing the code sent to it.
-- Null means not proven yet. Schools that already exist were set up by the owner, so they count as proven.
alter table public.schools add column verified_at timestamptz;
update public.schools set verified_at = created_at;
