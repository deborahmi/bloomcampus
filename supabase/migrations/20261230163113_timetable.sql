-- Period times are set once for the whole school; every period's clock time is worked out from them.
create table public.timetable_settings (
  school_id uuid primary key references public.schools (id) on delete cascade,
  first_period time not null default '08:00',
  period_minutes int not null default 40 check (period_minutes between 10 and 180),
  friday_minutes int not null default 30 check (friday_minutes between 10 and 180),
  long_break_after int not null default 4 check (long_break_after between 0 and 20),
  long_break_minutes int not null default 30 check (long_break_minutes between 0 and 180),
  short_break_after int not null default 9 check (short_break_after between 0 and 20),
  short_break_minutes int not null default 10 check (short_break_minutes between 0 and 180),
  closes time not null default '15:30',
  friday_closes time not null default '12:00'
);

-- What each class has in each period of each weekday (1 = Monday … 5 = Friday).
create table public.timetable_slots (
  classroom_id uuid not null,
  weekday int not null check (weekday between 1 and 5),
  period int not null check (period between 1 and 20),
  school_id uuid not null references public.schools (id) on delete cascade,
  class_subject_id uuid not null,
  primary key (classroom_id, weekday, period),
  foreign key (school_id, classroom_id) references public.classrooms (school_id, id) on delete cascade,
  foreign key (school_id, class_subject_id) references public.class_subjects (school_id, id) on delete cascade
);
create index timetable_slots_school_idx on public.timetable_slots (school_id);
create index timetable_slots_class_subject_idx on public.timetable_slots (class_subject_id);

alter table public.timetable_settings enable row level security;
alter table public.timetable_slots enable row level security;
revoke all on public.timetable_settings, public.timetable_slots from anon, authenticated;
grant select, insert, update, delete on public.timetable_settings, public.timetable_slots to authenticated, service_role;

-- Everyone in the school reads the timetable; management sets it.
create policy timetable_settings_read on public.timetable_settings for select to authenticated using ((select private.is_member(school_id)));
create policy timetable_settings_insert on public.timetable_settings for insert to authenticated with check ((select private.is_mgmt(school_id)));
create policy timetable_settings_update on public.timetable_settings for update to authenticated using ((select private.is_mgmt(school_id))) with check ((select private.is_mgmt(school_id)));
create policy timetable_slots_read on public.timetable_slots for select to authenticated using (private.is_member(school_id));
create policy timetable_slots_insert on public.timetable_slots for insert to authenticated with check (private.is_mgmt(school_id));
create policy timetable_slots_update on public.timetable_slots for update to authenticated using (private.is_mgmt(school_id)) with check (private.is_mgmt(school_id));
create policy timetable_slots_delete on public.timetable_slots for delete to authenticated using (private.is_mgmt(school_id));
