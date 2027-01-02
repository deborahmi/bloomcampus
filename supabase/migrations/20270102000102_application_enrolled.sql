-- Which student an accepted application became, so it is not added twice.
alter table public.applications add column enrolled_student_id uuid references public.students (id) on delete set null;
