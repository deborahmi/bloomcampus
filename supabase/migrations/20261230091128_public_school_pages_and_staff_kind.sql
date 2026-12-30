-- Staff are listed on three screens, as in the prototype: Teachers, School Accountants and Admins.
alter table public.staff add column kind text not null default 'teacher' check (kind in ('teacher', 'accountant', 'admin'));

-- Every active school has a public page. Visitors may read only what that page shows: never the plan.
grant select (id, name, slug, levels, boarding_mode, profile) on public.schools to anon;
create policy schools_public on public.schools for select to anon using (status = 'active');
