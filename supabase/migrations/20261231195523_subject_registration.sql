-- Subject registration: in classes where students choose their subjects (usually senior secondary),
-- each student registers a combination and the class teacher or management verifies it.

-- Subjects can be put into groups (Core, Science, Group A…). A "choose one" group lets a student pick one of its subjects.
create table public.subject_groups (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  pick_one boolean not null default false,
  sort_order int not null default 0,
  unique (school_id, id)
);
create unique index subject_groups_name_idx on public.subject_groups (school_id, lower(name));

alter table public.subjects
  add column group_id uuid,
  add column elective boolean not null default false,
  add constraint subjects_group_fk foreign key (school_id, group_id) references public.subject_groups (school_id, id) on delete set null (group_id);
create index subjects_group_idx on public.subjects (school_id, group_id) where group_id is not null;

-- Which classes register subjects, and the fewest subjects a student there may take.
alter table public.classrooms
  add column subject_choice boolean not null default false,
  add column min_subjects int check (min_subjects between 1 and 40);
update public.classrooms set subject_choice = true where level = 'secondary' and name ~* '^\s*(ss|sss|senior)';

-- One registration per student per class: they register again when promoted to a new class.
create table public.subject_registrations (
  student_id uuid not null, classroom_id uuid not null,
  school_id uuid not null references public.schools (id) on delete cascade,
  status text not null default 'submitted' check (status in ('submitted', 'verified')),
  submitted_at timestamptz not null default now(),
  verified_by uuid references auth.users (id),
  verified_at timestamptz,
  primary key (student_id, classroom_id),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade,
  foreign key (school_id, classroom_id) references public.classrooms (school_id, id) on delete cascade
);
create index subject_registrations_class_idx on public.subject_registrations (school_id, classroom_id);

-- The subjects a student registered for.
create table public.student_subjects (
  student_id uuid not null, class_subject_id uuid not null,
  school_id uuid not null references public.schools (id) on delete cascade,
  primary key (student_id, class_subject_id),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade,
  foreign key (school_id, class_subject_id) references public.class_subjects (school_id, id) on delete cascade
);
create index student_subjects_class_subject_idx on public.student_subjects (class_subject_id);
create index student_subjects_school_idx on public.student_subjects (school_id);

alter table public.subject_groups enable row level security;
alter table public.subject_registrations enable row level security;
alter table public.student_subjects enable row level security;
revoke all on public.subject_groups, public.subject_registrations, public.student_subjects from anon, authenticated;
grant select, insert, update, delete on public.subject_groups, public.subject_registrations, public.student_subjects to authenticated, service_role;

create policy subject_groups_read on public.subject_groups for select to authenticated using ((select private.is_member(school_id)));
create policy subject_groups_insert on public.subject_groups for insert to authenticated with check ((select private.is_mgmt(school_id)));
create policy subject_groups_update on public.subject_groups for update to authenticated using ((select private.is_mgmt(school_id))) with check ((select private.is_mgmt(school_id)));
create policy subject_groups_delete on public.subject_groups for delete to authenticated using ((select private.is_mgmt(school_id)));

-- Staff and the student see a registration. Management and the class teacher write it; a student's own
-- submission goes through the server, which checks the combination first.
create policy subject_registrations_read on public.subject_registrations for select to authenticated using ((select private.is_staff(school_id)) or private.is_my_student(student_id));
create policy subject_registrations_insert on public.subject_registrations for insert to authenticated with check (private.is_mgmt(school_id) or (private.is_staff(school_id) and private.is_class_teacher(classroom_id)));
create policy subject_registrations_update on public.subject_registrations for update to authenticated
  using (private.is_mgmt(school_id) or (private.is_staff(school_id) and private.is_class_teacher(classroom_id)))
  with check (private.is_mgmt(school_id) or (private.is_staff(school_id) and private.is_class_teacher(classroom_id)));
create policy subject_registrations_delete on public.subject_registrations for delete to authenticated using (private.is_mgmt(school_id) or (private.is_staff(school_id) and private.is_class_teacher(classroom_id)));

create policy student_subjects_read on public.student_subjects for select to authenticated using ((select private.is_staff(school_id)) or private.is_my_student(student_id));
create policy student_subjects_insert on public.student_subjects for insert to authenticated with check (private.is_mgmt(school_id) or (private.is_staff(school_id) and private.is_class_teacher_of(student_id)));
create policy student_subjects_delete on public.student_subjects for delete to authenticated using (private.is_mgmt(school_id) or (private.is_staff(school_id) and private.is_class_teacher_of(student_id)));
