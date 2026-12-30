-- A school with branches: each branch is a full school of its own (own staff, students, timetable, results,
-- plan and bill), and a group ties the branches together for the proprietor.
create table public.school_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);
alter table public.schools add column group_id uuid references public.school_groups (id) on delete set null;
alter table public.schools add column branch_name text;
create index schools_group_idx on public.schools (group_id);

alter table public.school_groups enable row level security;
revoke all on public.school_groups from anon, authenticated;
grant select on public.school_groups to authenticated;
grant select, insert, update, delete on public.school_groups to service_role;
-- You can see a group only if you belong to one of its branches. Groups and branches are created by the server.
create policy school_groups_read on public.school_groups for select to authenticated
  using (exists (select 1 from public.schools s where s.group_id = school_groups.id and private.is_member(s.id)));

-- A branch's public page may name its sister branches.
grant select (group_id, branch_name) on public.schools to anon;
