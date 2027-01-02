-- The homework register: each student's score for one piece of homework.
create table public.homework_scores (
  homework_id uuid not null references public.homework (id) on delete cascade,
  student_id uuid not null,
  school_id uuid not null references public.schools (id) on delete cascade,
  score numeric(6, 1) not null check (score >= 0),
  primary key (homework_id, student_id),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade
);
create index homework_scores_student_idx on public.homework_scores (student_id);
alter table public.homework_scores enable row level security;
revoke all on public.homework_scores from anon, authenticated;
grant select, insert, update, delete on public.homework_scores to authenticated, service_role;
-- Staff see the register; a student sees their own scores.
create policy homework_scores_read on public.homework_scores for select to authenticated
  using ((select private.is_staff(school_id)) or (select private.is_my_student(student_id)));
-- Management, or the teacher of that subject in that class, fills it in.
create policy homework_scores_write on public.homework_scores for all to authenticated
  using ((select private.is_staff(school_id)) and ((select private.is_mgmt(school_id)) or exists (select 1 from public.homework h where h.id = homework_id and h.school_id = homework_scores.school_id and private.teaches(h.class_subject_id))))
  with check ((select private.is_staff(school_id)) and ((select private.is_mgmt(school_id)) or exists (select 1 from public.homework h where h.id = homework_id and h.school_id = homework_scores.school_id and private.teaches(h.class_subject_id))));
