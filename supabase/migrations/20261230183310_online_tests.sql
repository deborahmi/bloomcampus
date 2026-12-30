-- Online tests (CBT). A test belongs to one subject in one class. Its questions carry the right answers,
-- so only staff can read this table; students get the questions from the server with the answers taken out.
create table public.cbt_tests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  class_subject_id uuid not null,
  term_id uuid not null,
  title text not null check (btrim(title) <> ''),
  minutes int not null default 30 check (minutes between 1 and 300),
  calculator boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'verified')),
  questions jsonb not null default '[]'::jsonb,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, class_subject_id) references public.class_subjects (school_id, id) on delete cascade,
  foreign key (school_id, term_id) references public.terms (school_id, id) on delete cascade
);
create index cbt_tests_school_idx on public.cbt_tests (school_id, created_at desc);
create index cbt_tests_class_subject_idx on public.cbt_tests (class_subject_id);
create index cbt_tests_term_idx on public.cbt_tests (school_id, term_id);

-- One sitting per student per test. Only the server writes here, after marking the answers itself.
create table public.cbt_attempts (
  test_id uuid not null, student_id uuid not null,
  school_id uuid not null references public.schools (id) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  answers jsonb not null default '[]'::jsonb,
  score numeric(8, 2), total numeric(8, 2), ca_saved numeric(6, 2),
  primary key (test_id, student_id),
  foreign key (school_id, test_id) references public.cbt_tests (school_id, id) on delete cascade,
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade
);
create index cbt_attempts_school_idx on public.cbt_attempts (school_id);
create index cbt_attempts_student_idx on public.cbt_attempts (student_id);

alter table public.cbt_tests enable row level security;
alter table public.cbt_attempts enable row level security;
revoke all on public.cbt_tests, public.cbt_attempts from anon, authenticated;
grant select, insert, update, delete on public.cbt_tests to authenticated;
grant select on public.cbt_attempts to authenticated;
grant select, insert, update, delete on public.cbt_tests, public.cbt_attempts to service_role;

create policy cbt_tests_read on public.cbt_tests for select to authenticated using ((select private.is_staff(school_id)));
-- A teacher can write a test for a subject they teach, but only as Pending. Verifying is management's.
create policy cbt_tests_insert on public.cbt_tests for insert to authenticated
  with check (private.is_mgmt(school_id) or (private.is_staff(school_id) and private.teaches(class_subject_id) and status = 'pending'));
create policy cbt_tests_update on public.cbt_tests for update to authenticated
  using (private.is_mgmt(school_id) or (private.is_staff(school_id) and private.teaches(class_subject_id)))
  with check (private.is_mgmt(school_id) or (private.is_staff(school_id) and private.teaches(class_subject_id) and status = 'pending'));
create policy cbt_tests_delete on public.cbt_tests for delete to authenticated
  using (private.is_mgmt(school_id) or (private.is_staff(school_id) and private.teaches(class_subject_id)));

create policy cbt_attempts_read on public.cbt_attempts for select to authenticated
  using ((select private.is_staff(school_id)) or private.is_my_student(student_id));
