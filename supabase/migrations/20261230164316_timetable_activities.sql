-- A period can hold an activity (debate, fellowship, clubs, quiz…) instead of a subject.
alter table public.timetable_slots alter column class_subject_id drop not null;
alter table public.timetable_slots add column label text;
alter table public.timetable_slots add constraint timetable_slots_subject_or_activity check ((class_subject_id is not null) <> (label is not null and length(btrim(label)) > 0));
-- The school's own list of activities to choose from.
alter table public.timetable_settings add column activities text[] not null default '{Assembly,Clubs,Debate,Fellowship,Quiz,Sports}';
