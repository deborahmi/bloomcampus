-- Bloom Campus: foundation.
-- Every school's rows carry school_id, and row-level security keeps one school from ever reading another's.
-- Helper functions live in the private schema, which is not exposed through the Data API.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create type public.school_status as enum ('pending', 'active', 'suspended');
create type public.plan_tier as enum ('basic', 'standard', 'premium');
create type public.member_role as enum ('admin', 'principal', 'vice_principal', 'head_teacher', 'accountant', 'teacher', 'house_staff', 'student');
create type public.school_section as enum ('all', 'nursery_primary', 'secondary');
create type public.school_level as enum ('nursery', 'primary', 'secondary');
create type public.residence as enum ('day', 'boarding');
create type public.record_status as enum ('active', 'inactive');
create type public.bill_scope as enum ('all', 'day', 'boarding');
create type public.pay_method as enum ('cash', 'pos', 'bank_transfer', 'paystack');
create type public.pay_status as enum ('success', 'pending_review', 'rejected', 'voided');

-- ---------- platform ----------
create table private.platform_owners (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  status public.school_status not null default 'pending',
  plan public.plan_tier not null default 'standard',
  levels public.school_level[] not null default '{primary}',
  boarding_mode text not null default 'day' check (boarding_mode in ('day', 'boarding', 'both')),
  profile jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null,
  section public.school_section not null default 'all',
  status public.record_status not null default 'active',
  created_at timestamptz not null default now(),
  unique (school_id, user_id, role)
);
create index memberships_user_idx on public.memberships (user_id);

-- ---------- who may do what ----------
create function private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.platform_owners o where o.user_id = (select auth.uid()));
$$;

create function private.has_role(p_school uuid, p_roles public.member_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and (
    exists (
      select 1 from public.memberships m
      where m.school_id = p_school and m.user_id = (select auth.uid())
        and m.status = 'active' and m.role = any (p_roles)
    )
    or exists (select 1 from private.platform_owners o where o.user_id = (select auth.uid()))
  );
$$;

create function private.is_member(p_school uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role(p_school, enum_range(null::public.member_role));
$$;
create function private.is_staff(p_school uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role(p_school, '{admin,principal,vice_principal,head_teacher,accountant,teacher,house_staff}');
$$;
create function private.is_mgmt(p_school uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role(p_school, '{admin,principal,vice_principal,head_teacher}');
$$;
create function private.is_admin(p_school uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role(p_school, '{admin}');
$$;
create function private.is_finance(p_school uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role(p_school, '{admin,accountant}');
$$;

-- ---------- school set-up ----------
create table public.terms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  session_year int not null,
  term_no int not null check (term_no between 1 and 3),
  starts_on date not null,
  ends_on date not null,
  next_term_begins date,
  is_current boolean not null default false,
  results_released boolean not null default false,
  unique (school_id, session_year, term_no),
  unique (school_id, id),
  check (ends_on > starts_on)
);
create unique index terms_one_current on public.terms (school_id) where is_current;

create table public.staff (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  title text, surname text not null, first_name text not null,
  phone text, email text, address text,
  position text not null default 'Teacher',
  section public.school_section not null default 'all',
  status public.record_status not null default 'active',
  created_at timestamptz not null default now(),
  unique (school_id, id)
);
create index staff_school_idx on public.staff (school_id);
create index staff_user_idx on public.staff (user_id);

-- Salary details sit in their own table so teachers can read the staff list without seeing pay.
create table public.staff_pay (
  staff_id uuid primary key,
  school_id uuid not null references public.schools (id) on delete cascade,
  salary numeric(14, 2) not null default 0 check (salary >= 0),
  pay_period text not null default 'month' check (pay_period in ('week', 'month', 'year')),
  tax_id text, bank_details text,
  foreign key (school_id, staff_id) references public.staff (school_id, id) on delete cascade
);
create index staff_pay_school_idx on public.staff_pay (school_id);

create table public.classrooms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null,
  level public.school_level not null,
  stream text,
  sort_order int not null default 0,
  class_teacher_id uuid, second_teacher_id uuid,
  unique (school_id, name),
  unique (school_id, id),
  foreign key (school_id, class_teacher_id) references public.staff (school_id, id),
  foreign key (school_id, second_teacher_id) references public.staff (school_id, id)
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null,
  status public.record_status not null default 'active',
  unique (school_id, name),
  unique (school_id, id)
);

-- A subject taught in a class, and who teaches it.
create table public.class_subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  classroom_id uuid not null, subject_id uuid not null, teacher_id uuid,
  unique (classroom_id, subject_id),
  unique (school_id, id),
  foreign key (school_id, classroom_id) references public.classrooms (school_id, id) on delete cascade,
  foreign key (school_id, subject_id) references public.subjects (school_id, id) on delete cascade,
  foreign key (school_id, teacher_id) references public.staff (school_id, id)
);
create index class_subjects_school_idx on public.class_subjects (school_id);
create index class_subjects_teacher_idx on public.class_subjects (teacher_id);

create table public.grading_schemes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  classroom_id uuid, subject_id uuid,
  from_year int not null, to_year int,
  ca1_max numeric(6, 2) not null default 30, ca2_max numeric(6, 2) not null default 0,
  ca3_max numeric(6, 2) not null default 0, exam_max numeric(6, 2) not null default 70,
  bands jsonb not null default '[]'::jsonb,
  foreign key (school_id, classroom_id) references public.classrooms (school_id, id) on delete cascade,
  foreign key (school_id, subject_id) references public.subjects (school_id, id) on delete cascade
);
create index grading_schemes_school_idx on public.grading_schemes (school_id);

-- ---------- people ----------
create table public.parents (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null, phone text, email text,
  unique (school_id, id)
);
create index parents_school_idx on public.parents (school_id);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  admission_no text not null,
  surname text not null, first_name text not null, other_name text,
  gender text not null check (gender in ('Male', 'Female')),
  date_of_birth date,
  classroom_id uuid not null,
  parent_id uuid not null,
  residence public.residence not null default 'day',
  status public.record_status not null default 'active',
  address text, photo_path text,
  created_at timestamptz not null default now(),
  unique (school_id, admission_no),
  unique (school_id, id),
  foreign key (school_id, classroom_id) references public.classrooms (school_id, id),
  foreign key (school_id, parent_id) references public.parents (school_id, id)
);
create index students_classroom_idx on public.students (classroom_id);
create index students_parent_idx on public.students (parent_id);
create index students_user_idx on public.students (user_id);

create function private.is_my_student(p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.students s where s.id = p_student and s.user_id = (select auth.uid()));
$$;

-- True when the signed-in person teaches this class subject, or is the class teacher of its class.
create function private.teaches(p_class_subject uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.class_subjects cs
    join public.classrooms c on c.id = cs.classroom_id
    join public.staff st on st.id in (cs.teacher_id, c.class_teacher_id, c.second_teacher_id)
    where cs.id = p_class_subject and st.user_id = (select auth.uid()) and st.status = 'active'
  );
$$;

-- ---------- scores and report cards ----------
create table public.scores (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  term_id uuid not null, student_id uuid not null, class_subject_id uuid not null,
  ca numeric(6, 2) check (ca >= 0), exam numeric(6, 2) check (exam >= 0),
  updated_at timestamptz not null default now(),
  unique (term_id, student_id, class_subject_id),
  foreign key (school_id, term_id) references public.terms (school_id, id) on delete cascade,
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade,
  foreign key (school_id, class_subject_id) references public.class_subjects (school_id, id) on delete cascade
);
create index scores_school_idx on public.scores (school_id);
create index scores_student_idx on public.scores (student_id);
create index scores_class_subject_idx on public.scores (class_subject_id);

-- Once a teacher submits, the scores for that subject and term are read-only until management reopens them.
create table public.score_locks (
  term_id uuid not null, class_subject_id uuid not null,
  school_id uuid not null references public.schools (id) on delete cascade,
  submitted_by uuid references auth.users (id), submitted_at timestamptz not null default now(),
  primary key (term_id, class_subject_id),
  foreign key (school_id, term_id) references public.terms (school_id, id) on delete cascade,
  foreign key (school_id, class_subject_id) references public.class_subjects (school_id, id) on delete cascade
);
create index score_locks_school_idx on public.score_locks (school_id);

create function private.scores_open(p_term uuid, p_class_subject uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.score_locks l where l.term_id = p_term and l.class_subject_id = p_class_subject)
     and not exists (select 1 from public.terms t where t.id = p_term and t.results_released);
$$;

create table public.report_cards (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  term_id uuid not null, student_id uuid not null, classroom_id uuid not null,
  teacher_comment text, head_comment text,
  times_open int, times_present int,
  teacher_signed boolean not null default false, head_signed boolean not null default false,
  unique (term_id, student_id),
  foreign key (school_id, term_id) references public.terms (school_id, id) on delete cascade,
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade,
  foreign key (school_id, classroom_id) references public.classrooms (school_id, id),
  check (times_present is null or times_open is null or times_present <= times_open)
);
create index report_cards_school_idx on public.report_cards (school_id);
create index report_cards_student_idx on public.report_cards (student_id);

-- ---------- fees ----------
create table public.bills (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  term_id uuid not null, name text not null,
  classroom_id uuid,                       -- null means every class
  applies_to public.bill_scope not null default 'all',
  amount numeric(14, 2) not null check (amount >= 0),          -- day students, or everyone
  amount_boarding numeric(14, 2) check (amount_boarding >= 0), -- boarders, when different
  compulsory boolean not null default true,
  is_hostel boolean not null default false,
  due_on date,
  unique (school_id, id),
  foreign key (school_id, term_id) references public.terms (school_id, id) on delete cascade,
  foreign key (school_id, classroom_id) references public.classrooms (school_id, id) on delete cascade
);
create index bills_school_term_idx on public.bills (school_id, term_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  student_id uuid not null,
  amount numeric(14, 2) not null check (amount > 0),
  method public.pay_method not null,
  status public.pay_status not null default 'success',
  reference text, note text,
  recorded_by uuid references auth.users (id),
  paid_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, student_id) references public.students (school_id, id)
);
create index payments_school_idx on public.payments (school_id, paid_at desc);
create index payments_student_idx on public.payments (student_id);

create table public.payment_allocations (
  payment_id uuid not null, bill_id uuid not null,
  school_id uuid not null references public.schools (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  primary key (payment_id, bill_id),
  foreign key (school_id, payment_id) references public.payments (school_id, id) on delete cascade,
  foreign key (school_id, bill_id) references public.bills (school_id, id)
);
create index payment_allocations_school_idx on public.payment_allocations (school_id);
create index payment_allocations_bill_idx on public.payment_allocations (bill_id);

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  payment_id uuid not null,
  number text not null,
  is_void boolean not null default false, void_reason text,
  issued_at timestamptz not null default now(),
  unique (school_id, number),
  unique (payment_id),
  foreign key (school_id, payment_id) references public.payments (school_id, id) on delete cascade
);

create function private.is_my_payment(p_payment uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.payments p join public.students s on s.id = p.student_id
    where p.id = p_payment and s.user_id = (select auth.uid())
  );
$$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;

-- ---------- access: only signed-in people, and only through the rules below ----------
grant select, insert, update, delete on all tables in schema public to authenticated;
-- A school admin may edit the school's details, but never its plan or status.
revoke insert, update, delete on public.schools from authenticated;
grant update (name, levels, boarding_mode, profile) on public.schools to authenticated;

alter table public.schools enable row level security;
alter table public.memberships enable row level security;
alter table public.terms enable row level security;
alter table public.staff enable row level security;
alter table public.staff_pay enable row level security;
alter table public.classrooms enable row level security;
alter table public.subjects enable row level security;
alter table public.class_subjects enable row level security;
alter table public.grading_schemes enable row level security;
alter table public.parents enable row level security;
alter table public.students enable row level security;
alter table public.scores enable row level security;
alter table public.score_locks enable row level security;
alter table public.report_cards enable row level security;
alter table public.bills enable row level security;
alter table public.payments enable row level security;
alter table public.payment_allocations enable row level security;
alter table public.receipts enable row level security;

create policy schools_read on public.schools for select to authenticated using ((select private.is_member(id)));
create policy schools_update on public.schools for update to authenticated
  using ((select private.is_admin(id))) with check ((select private.is_admin(id)));

create policy memberships_read on public.memberships for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_mgmt(school_id)));
create policy memberships_insert on public.memberships for insert to authenticated with check ((select private.is_admin(school_id)));
create policy memberships_update on public.memberships for update to authenticated
  using ((select private.is_admin(school_id))) with check ((select private.is_admin(school_id)));
create policy memberships_delete on public.memberships for delete to authenticated using ((select private.is_admin(school_id)));

-- Set-up tables: everyone in the school reads, management writes.
do $$
declare t text;
begin
  foreach t in array array['terms', 'classrooms', 'subjects', 'class_subjects', 'grading_schemes', 'bills'] loop
    execute format('create policy %1$s_read on public.%1$I for select to authenticated using (private.is_member(school_id))', t);
    execute format('create policy %1$s_insert on public.%1$I for insert to authenticated with check (private.is_mgmt(school_id))', t);
    execute format('create policy %1$s_update on public.%1$I for update to authenticated using (private.is_mgmt(school_id)) with check (private.is_mgmt(school_id))', t);
    execute format('create policy %1$s_delete on public.%1$I for delete to authenticated using (private.is_mgmt(school_id))', t);
  end loop;
  -- Staff-only reading, management writing.
  foreach t in array array['staff', 'parents'] loop
    execute format('create policy %1$s_read on public.%1$I for select to authenticated using (private.is_staff(school_id))', t);
    execute format('create policy %1$s_insert on public.%1$I for insert to authenticated with check (private.is_mgmt(school_id))', t);
    execute format('create policy %1$s_update on public.%1$I for update to authenticated using (private.is_mgmt(school_id)) with check (private.is_mgmt(school_id))', t);
    execute format('create policy %1$s_delete on public.%1$I for delete to authenticated using (private.is_mgmt(school_id))', t);
  end loop;
  -- Money: admin and accountant write.
  foreach t in array array['payments', 'payment_allocations', 'receipts'] loop
    execute format('create policy %1$s_insert on public.%1$I for insert to authenticated with check (private.is_finance(school_id))', t);
    execute format('create policy %1$s_update on public.%1$I for update to authenticated using (private.is_finance(school_id)) with check (private.is_finance(school_id))', t);
  end loop;
end $$;

create policy staff_pay_read on public.staff_pay for select to authenticated
  using (private.is_finance(school_id) or exists (select 1 from public.staff s where s.id = staff_id and s.user_id = (select auth.uid())));
create policy staff_pay_insert on public.staff_pay for insert to authenticated with check (private.is_finance(school_id));
create policy staff_pay_update on public.staff_pay for update to authenticated
  using (private.is_finance(school_id)) with check (private.is_finance(school_id));
create policy staff_pay_delete on public.staff_pay for delete to authenticated using (private.is_admin(school_id));

create policy students_read on public.students for select to authenticated
  using (private.is_staff(school_id) or user_id = (select auth.uid()));
create policy students_insert on public.students for insert to authenticated with check (private.is_mgmt(school_id));
create policy students_update on public.students for update to authenticated
  using (private.is_mgmt(school_id)) with check (private.is_mgmt(school_id));
create policy students_delete on public.students for delete to authenticated using (private.is_mgmt(school_id));

-- Scores: staff read; the subject's teacher or management write, and only while the scores are open.
-- Students never read this table directly: report cards are served by the app after the release and fee checks.
create policy scores_read on public.scores for select to authenticated using (private.is_staff(school_id));
create policy scores_insert on public.scores for insert to authenticated
  with check (private.is_staff(school_id) and (private.is_mgmt(school_id) or private.teaches(class_subject_id)) and private.scores_open(term_id, class_subject_id));
create policy scores_update on public.scores for update to authenticated
  using (private.is_staff(school_id) and (private.is_mgmt(school_id) or private.teaches(class_subject_id)) and private.scores_open(term_id, class_subject_id))
  with check (private.is_staff(school_id) and (private.is_mgmt(school_id) or private.teaches(class_subject_id)) and private.scores_open(term_id, class_subject_id));
create policy scores_delete on public.scores for delete to authenticated
  using (private.is_mgmt(school_id) and private.scores_open(term_id, class_subject_id));

create policy score_locks_read on public.score_locks for select to authenticated using (private.is_staff(school_id));
create policy score_locks_insert on public.score_locks for insert to authenticated
  with check (private.is_staff(school_id) and (private.is_mgmt(school_id) or private.teaches(class_subject_id)));
create policy score_locks_delete on public.score_locks for delete to authenticated using (private.is_mgmt(school_id));

create policy report_cards_read on public.report_cards for select to authenticated using (private.is_staff(school_id));
create policy report_cards_insert on public.report_cards for insert to authenticated with check (private.is_staff(school_id));
create policy report_cards_update on public.report_cards for update to authenticated
  using (private.is_staff(school_id)) with check (private.is_staff(school_id));
create policy report_cards_delete on public.report_cards for delete to authenticated using (private.is_mgmt(school_id));

create policy payments_read on public.payments for select to authenticated
  using (private.is_finance(school_id) or private.is_mgmt(school_id) or private.is_my_student(student_id));
create policy payment_allocations_read on public.payment_allocations for select to authenticated
  using (private.is_finance(school_id) or private.is_mgmt(school_id) or private.is_my_payment(payment_id));
create policy receipts_read on public.receipts for select to authenticated
  using (private.is_finance(school_id) or private.is_mgmt(school_id) or private.is_my_payment(payment_id));
