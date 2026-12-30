-- Notices the school posts to its portals, for everyone or for one class.
create table public.notices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  classroom_id uuid,
  title text not null, body text not null,
  expires_on date,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  foreign key (school_id, classroom_id) references public.classrooms (school_id, id) on delete cascade
);
create index notices_school_idx on public.notices (school_id, created_at desc);

-- Homework a teacher sets for one subject in one class: a list of tasks, each with its marks.
create table public.homework (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  class_subject_id uuid not null,
  due_on date not null,
  calculator boolean not null default false,
  tasks jsonb not null default '[]'::jsonb,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  foreign key (school_id, class_subject_id) references public.class_subjects (school_id, id) on delete cascade
);
create index homework_school_idx on public.homework (school_id, due_on desc);
create index homework_class_subject_idx on public.homework (class_subject_id);

-- A teacher's short report on a class for a day.
create table public.daily_reports (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  classroom_id uuid not null,
  report_date date not null default current_date,
  body text not null,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  foreign key (school_id, classroom_id) references public.classrooms (school_id, id) on delete cascade
);
create index daily_reports_school_idx on public.daily_reports (school_id, report_date desc);

-- The class register: one mark per student per day.
create table public.attendance (
  student_id uuid not null,
  day date not null,
  school_id uuid not null references public.schools (id) on delete cascade,
  status text not null check (status in ('present', 'late', 'absent')),
  marked_by uuid references auth.users (id),
  primary key (student_id, day),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade
);
create index attendance_school_day_idx on public.attendance (school_id, day);

-- The staff time book: when each member of staff came in and left.
create table public.staff_attendance (
  staff_id uuid not null,
  day date not null,
  school_id uuid not null references public.schools (id) on delete cascade,
  time_in time, time_out time,
  primary key (staff_id, day),
  foreign key (school_id, staff_id) references public.staff (school_id, id) on delete cascade,
  check (time_in is not null or time_out is not null)
);
create index staff_attendance_school_day_idx on public.staff_attendance (school_id, day);

alter table public.notices enable row level security;
alter table public.homework enable row level security;
alter table public.daily_reports enable row level security;
alter table public.attendance enable row level security;
alter table public.staff_attendance enable row level security;
revoke all on public.notices, public.homework, public.daily_reports, public.attendance, public.staff_attendance from anon, authenticated;
grant select, insert, update, delete on public.notices, public.homework, public.daily_reports, public.attendance, public.staff_attendance to authenticated, service_role;

create policy notices_read on public.notices for select to authenticated using (private.is_member(school_id));
create policy notices_insert on public.notices for insert to authenticated with check (private.is_mgmt(school_id));
create policy notices_update on public.notices for update to authenticated using (private.is_mgmt(school_id)) with check (private.is_mgmt(school_id));
create policy notices_delete on public.notices for delete to authenticated using (private.is_mgmt(school_id));

-- Homework: everyone in the school reads; the subject's teacher or management sets it.
create policy homework_read on public.homework for select to authenticated using (private.is_member(school_id));
create policy homework_insert on public.homework for insert to authenticated with check (private.is_staff(school_id) and (private.is_mgmt(school_id) or private.teaches(class_subject_id)));
create policy homework_update on public.homework for update to authenticated using (private.is_staff(school_id) and (private.is_mgmt(school_id) or private.teaches(class_subject_id))) with check (private.is_staff(school_id) and (private.is_mgmt(school_id) or private.teaches(class_subject_id)));
create policy homework_delete on public.homework for delete to authenticated using (private.is_staff(school_id) and (private.is_mgmt(school_id) or private.teaches(class_subject_id)));

create policy daily_reports_read on public.daily_reports for select to authenticated using (private.is_staff(school_id));
create policy daily_reports_insert on public.daily_reports for insert to authenticated with check (private.is_staff(school_id));
create policy daily_reports_update on public.daily_reports for update to authenticated using (private.is_mgmt(school_id) or created_by = (select auth.uid())) with check (private.is_staff(school_id));
create policy daily_reports_delete on public.daily_reports for delete to authenticated using (private.is_mgmt(school_id) or (private.is_staff(school_id) and created_by = (select auth.uid())));

-- The register: staff mark it; a student sees only their own marks.
create policy attendance_read on public.attendance for select to authenticated using (private.is_staff(school_id) or private.is_my_student(student_id));
create policy attendance_insert on public.attendance for insert to authenticated with check (private.is_staff(school_id));
create policy attendance_update on public.attendance for update to authenticated using (private.is_staff(school_id)) with check (private.is_staff(school_id));
create policy attendance_delete on public.attendance for delete to authenticated using (private.is_mgmt(school_id));

-- The staff time book: management keeps it; each person sees their own line.
create policy staff_attendance_read on public.staff_attendance for select to authenticated
  using (private.is_mgmt(school_id) or exists (select 1 from public.staff s where s.id = staff_id and s.user_id = (select auth.uid())));
create policy staff_attendance_insert on public.staff_attendance for insert to authenticated with check (private.is_mgmt(school_id));
create policy staff_attendance_update on public.staff_attendance for update to authenticated using (private.is_mgmt(school_id)) with check (private.is_mgmt(school_id));
create policy staff_attendance_delete on public.staff_attendance for delete to authenticated using (private.is_mgmt(school_id));
