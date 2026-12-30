-- Lesson notes a teacher writes for one subject in one class, by week.
create table public.lesson_notes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  class_subject_id uuid not null,
  term_id uuid,
  week int check (week between 1 and 20),
  topic text not null check (btrim(topic) <> ''),
  body text not null default '',
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  foreign key (school_id, class_subject_id) references public.class_subjects (school_id, id) on delete cascade,
  foreign key (school_id, term_id) references public.terms (school_id, id) on delete set null (term_id)
);
create index lesson_notes_school_idx on public.lesson_notes (school_id, created_at desc);
create index lesson_notes_class_subject_idx on public.lesson_notes (class_subject_id);
create index lesson_notes_term_idx on public.lesson_notes (school_id, term_id);

-- Newsletters the school's management writes for parents.
create table public.newsletters (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  title text not null check (btrim(title) <> ''),
  body text not null check (btrim(body) <> ''),
  issue_date date not null default current_date,
  audience public.school_section not null default 'all',
  author text,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index newsletters_school_idx on public.newsletters (school_id, issue_date desc);

-- What the school spends. Paying a month's salaries adds one line here.
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  item text not null check (btrim(item) <> ''),
  category text not null default 'General',
  amount numeric(14, 2) not null check (amount >= 0),
  spent_on date not null default current_date,
  payroll_month text check (payroll_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  unique (school_id, payroll_month)
);
create index expenses_school_idx on public.expenses (school_id, spent_on desc);

-- One payroll per school per month. The accountant prepares and submits it, the school admin verifies it,
-- then the salaries are marked paid. From 'submitted' on, the staff lines are a fixed copy.
create table public.payroll_runs (
  school_id uuid not null references public.schools (id) on delete cascade,
  month text not null check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  status text not null default 'draft' check (status in ('draft', 'submitted', 'verified', 'paid')),
  total numeric(14, 2) not null default 0 check (total >= 0),
  lines jsonb not null default '[]'::jsonb,
  submitted_by uuid references auth.users (id),
  verified_by uuid references auth.users (id),
  updated_at timestamptz not null default now(),
  primary key (school_id, month)
);

alter table public.lesson_notes enable row level security;
alter table public.newsletters enable row level security;
alter table public.expenses enable row level security;
alter table public.payroll_runs enable row level security;
revoke all on public.lesson_notes, public.newsletters, public.expenses, public.payroll_runs from anon, authenticated;
grant select, insert, update, delete on public.lesson_notes, public.newsletters, public.expenses, public.payroll_runs to authenticated, service_role;

create policy lesson_notes_read on public.lesson_notes for select to authenticated using ((select private.is_member(school_id)));
create policy lesson_notes_insert on public.lesson_notes for insert to authenticated with check (private.is_staff(school_id) and (private.is_mgmt(school_id) or private.teaches(class_subject_id)));
create policy lesson_notes_update on public.lesson_notes for update to authenticated using (private.is_staff(school_id) and (private.is_mgmt(school_id) or private.teaches(class_subject_id))) with check (private.is_staff(school_id) and (private.is_mgmt(school_id) or private.teaches(class_subject_id)));
create policy lesson_notes_delete on public.lesson_notes for delete to authenticated using (private.is_staff(school_id) and (private.is_mgmt(school_id) or private.teaches(class_subject_id)));

create policy newsletters_read on public.newsletters for select to authenticated using ((select private.is_member(school_id)));
create policy newsletters_insert on public.newsletters for insert to authenticated with check ((select private.is_mgmt(school_id)));
create policy newsletters_update on public.newsletters for update to authenticated using ((select private.is_mgmt(school_id))) with check ((select private.is_mgmt(school_id)));
create policy newsletters_delete on public.newsletters for delete to authenticated using ((select private.is_mgmt(school_id)));

create policy expenses_read on public.expenses for select to authenticated using ((select private.is_finance(school_id)));
create policy expenses_insert on public.expenses for insert to authenticated with check ((select private.is_finance(school_id)));
create policy expenses_update on public.expenses for update to authenticated using ((select private.is_finance(school_id))) with check ((select private.is_finance(school_id)));
create policy expenses_delete on public.expenses for delete to authenticated using ((select private.is_finance(school_id)));

-- The accountant can only work on a payroll that is still a draft or submitted, and can only leave it in one of
-- those two states. Verifying it and marking it paid are the school admin's.
create policy payroll_runs_read on public.payroll_runs for select to authenticated using ((select private.is_finance(school_id)));
create policy payroll_runs_insert on public.payroll_runs for insert to authenticated
  with check ((select private.is_admin(school_id)) or ((select private.is_finance(school_id)) and status in ('draft', 'submitted')));
create policy payroll_runs_update on public.payroll_runs for update to authenticated
  using ((select private.is_admin(school_id)) or ((select private.is_finance(school_id)) and status in ('draft', 'submitted')))
  with check ((select private.is_admin(school_id)) or ((select private.is_finance(school_id)) and status in ('draft', 'submitted')));
create policy payroll_runs_delete on public.payroll_runs for delete to authenticated using ((select private.is_admin(school_id)));
