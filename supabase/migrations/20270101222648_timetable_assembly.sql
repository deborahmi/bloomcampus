-- Assembly before the first period, and Friday's own long break.
alter table public.timetable_settings
  add column assembly_minutes int not null default 10 check (assembly_minutes between 0 and 120),
  add column friday_break_after int not null default 3 check (friday_break_after between 0 and 20);
-- Schools that already saved their times keep the Friday break where it was.
update public.timetable_settings set friday_break_after = long_break_after;
