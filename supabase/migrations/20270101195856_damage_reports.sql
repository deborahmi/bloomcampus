-- A bill can now be for one student only (a damage charge, for example) instead of a whole class.
alter table public.bills add column student_id uuid,
  add constraint bills_student_fk foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade;
create index bills_student_idx on public.bills (school_id, student_id) where student_id is not null;

-- Damage reports: any staff member reports damaged property; the accountant or management reviews it
-- and may bill the student.
create table public.damage_reports (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  student_id uuid not null,
  item text not null check (btrim(item) <> ''),
  details text,
  cost numeric(14, 2) check (cost >= 0),          -- what the reporter thinks it will cost, if they know
  status text not null default 'pending' check (status in ('pending', 'billed', 'dismissed')),
  decision_note text,
  bill_id uuid,
  reported_by uuid not null default auth.uid() references auth.users (id),
  decided_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade,
  foreign key (school_id, bill_id) references public.bills (school_id, id) on delete set null (bill_id)
);
create index damage_reports_school_idx on public.damage_reports (school_id, created_at desc);
create index damage_reports_student_idx on public.damage_reports (student_id);

alter table public.damage_reports enable row level security;
revoke all on public.damage_reports from anon, authenticated;
grant select, insert, update, delete on public.damage_reports to authenticated, service_role;
-- A staff member sees the reports they made; the accountant and management see all of them.
create policy damage_reports_read on public.damage_reports for select to authenticated
  using ((select private.is_finance(school_id)) or (select private.is_mgmt(school_id)) or (reported_by = (select auth.uid()) and (select private.is_staff(school_id))));
-- A new report is always pending and always in the reporter's own name.
create policy damage_reports_insert on public.damage_reports for insert to authenticated
  with check ((select private.is_staff(school_id)) and reported_by = (select auth.uid()) and status = 'pending' and bill_id is null);
create policy damage_reports_update on public.damage_reports for update to authenticated
  using ((select private.is_finance(school_id)) or (select private.is_mgmt(school_id)))
  with check ((select private.is_finance(school_id)) or (select private.is_mgmt(school_id)));
create policy damage_reports_delete on public.damage_reports for delete to authenticated
  using ((select private.is_finance(school_id)) or (select private.is_mgmt(school_id)) or (reported_by = (select auth.uid()) and status = 'pending' and (select private.is_staff(school_id))));
