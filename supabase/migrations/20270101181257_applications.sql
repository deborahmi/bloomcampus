-- Applications sent from a school's public page: a child's place, or a job.
-- Visitors never write this table themselves. The server checks that the school is taking applications
-- and saves the form; the school's management reads and decides.
create table public.applications (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  kind text not null check (kind in ('student', 'staff')),
  name text not null check (btrim(name) <> ''),
  wanted text,            -- the class applied for, or the position
  gender text,
  date_of_birth date,
  guardian_name text,
  phone text,
  email text,
  note text,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  decided_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index applications_school_idx on public.applications (school_id, created_at desc);

alter table public.applications enable row level security;
revoke all on public.applications from anon, authenticated;
grant select, update, delete on public.applications to authenticated;
grant select, insert, update, delete on public.applications to service_role;
create policy applications_read on public.applications for select to authenticated using ((select private.is_mgmt(school_id)));
create policy applications_update on public.applications for update to authenticated using ((select private.is_mgmt(school_id))) with check ((select private.is_mgmt(school_id)));
create policy applications_delete on public.applications for delete to authenticated using ((select private.is_mgmt(school_id)));
