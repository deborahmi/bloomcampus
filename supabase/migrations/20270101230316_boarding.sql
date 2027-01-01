-- Boarding: hostels, who looks after them, rooms and bunks, roll call, fee verification and check-in,
-- exeat passes, incidents and sick bay, and messages to boarders' parents.
create table public.hostels (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  gender text not null default 'Female' check (gender in ('Male', 'Female')),
  created_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, name)
);
create table public.hostel_staff (
  hostel_id uuid not null,
  staff_id uuid not null,
  school_id uuid not null references public.schools (id) on delete cascade,
  primary key (hostel_id, staff_id),
  foreign key (school_id, hostel_id) references public.hostels (school_id, id) on delete cascade,
  foreign key (school_id, staff_id) references public.staff (school_id, id) on delete cascade
);
create index hostel_staff_staff_idx on public.hostel_staff (staff_id);
create table public.hostel_rooms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  hostel_id uuid not null,
  name text not null check (btrim(name) <> ''),
  beds int not null check (beds between 1 and 40),
  unique (school_id, id),
  unique (hostel_id, name),
  foreign key (school_id, hostel_id) references public.hostels (school_id, id) on delete cascade
);
-- One bunk per boarder, and one boarder per bunk.
create table public.hostel_allocations (
  student_id uuid primary key,
  school_id uuid not null references public.schools (id) on delete cascade,
  hostel_id uuid not null,
  room_id uuid not null,
  bed int not null check (bed >= 1),
  unique (room_id, bed),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade,
  foreign key (school_id, hostel_id) references public.hostels (school_id, id) on delete cascade,
  foreign key (school_id, room_id) references public.hostel_rooms (school_id, id)
);
create index hostel_allocations_hostel_idx on public.hostel_allocations (hostel_id);
create table public.hostel_roll (
  hostel_id uuid not null,
  day date not null,
  session text not null check (session in ('Morning', 'Evening', 'Night')),
  student_id uuid not null,
  school_id uuid not null references public.schools (id) on delete cascade,
  status text not null check (status in ('Present', 'Absent', 'Late')),
  primary key (hostel_id, day, session, student_id),
  foreign key (school_id, hostel_id) references public.hostels (school_id, id) on delete cascade,
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade
);
-- Per term: who confirmed a boarder's fees, and when the boarder was checked in.
create table public.hostel_term_status (
  student_id uuid not null,
  term_id uuid not null,
  school_id uuid not null references public.schools (id) on delete cascade,
  verified_by text, verified_at timestamptz,
  checked_in_by text, checked_in_at timestamptz,
  primary key (student_id, term_id),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade,
  foreign key (school_id, term_id) references public.terms (school_id, id) on delete cascade
);
create table public.exeats (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  pass_no int not null default 0,
  student_id uuid not null,
  hostel_id uuid not null,
  leave_at timestamptz not null,
  back_at timestamptz not null,
  destination text not null check (btrim(destination) <> ''),
  reason text not null check (btrim(reason) <> ''),
  contact text,
  status text not null default 'Pending' check (status in ('Pending', 'Approved', 'Rejected', 'Left', 'Returned')),
  note text,
  decided_by text,
  created_at timestamptz not null default now(),
  check (back_at > leave_at),
  unique (school_id, pass_no),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade,
  foreign key (school_id, hostel_id) references public.hostels (school_id, id) on delete cascade
);
create index exeats_hostel_idx on public.exeats (hostel_id, created_at desc);
create index exeats_student_idx on public.exeats (student_id);
-- Pass numbers count up within each school: 1, 2, 3…
create function private.number_exeat() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.school_id::text));
  select coalesce(max(pass_no), 0) + 1 into new.pass_no from public.exeats where school_id = new.school_id;
  return new;
end $$;
create trigger exeats_number before insert on public.exeats for each row execute function private.number_exeat();

create table public.hostel_incidents (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  hostel_id uuid not null,
  day date not null default current_date,
  kind text not null check (kind in ('Incident', 'Sick bay')),
  student_ids uuid[] not null check (cardinality(student_ids) between 1 and 200),
  details text not null check (btrim(details) <> ''),
  action text,
  parent_told boolean not null default false,
  status text not null check (status in ('Recorded', 'In sick bay', 'Discharged')),
  recorded_by text,
  created_at timestamptz not null default now(),
  foreign key (school_id, hostel_id) references public.hostels (school_id, id) on delete cascade
);
create index hostel_incidents_hostel_idx on public.hostel_incidents (hostel_id, created_at desc);
create table public.hostel_messages (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  hostel_id uuid not null,
  kind text not null,
  subject text not null check (btrim(subject) <> ''),
  body text not null check (btrim(body) <> ''),
  sent_by text,
  created_at timestamptz not null default now(),
  foreign key (school_id, hostel_id) references public.hostels (school_id, id) on delete cascade
);
create index hostel_messages_hostel_idx on public.hostel_messages (hostel_id, created_at desc);

-- A house master or mistress looks after the hostels they are named on.
create function private.looks_after(p_hostel uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.hostel_staff hs
    join public.staff st on st.id = hs.staff_id
    where hs.hostel_id = p_hostel and st.user_id = (select auth.uid()) and st.status = 'active'
      and private.has_role(hs.school_id, '{house_staff}')
  );
$$;

alter table public.hostels enable row level security;
alter table public.hostel_staff enable row level security;
alter table public.hostel_rooms enable row level security;
alter table public.hostel_allocations enable row level security;
alter table public.hostel_roll enable row level security;
alter table public.hostel_term_status enable row level security;
alter table public.exeats enable row level security;
alter table public.hostel_incidents enable row level security;
alter table public.hostel_messages enable row level security;
revoke all on public.hostels, public.hostel_staff, public.hostel_rooms, public.hostel_allocations, public.hostel_roll, public.hostel_term_status, public.exeats, public.hostel_incidents, public.hostel_messages from anon, authenticated;
grant select, insert, update, delete on public.hostels, public.hostel_staff, public.hostel_rooms, public.hostel_allocations, public.hostel_roll, public.hostel_term_status, public.exeats, public.hostel_incidents, public.hostel_messages to authenticated, service_role;

-- Setting up hostels, their staff and rooms is for the school's management. Everyone in the school can see them.
create policy hostels_read on public.hostels for select to authenticated using ((select private.is_member(school_id)));
create policy hostels_write on public.hostels for all to authenticated using ((select private.is_mgmt(school_id))) with check ((select private.is_mgmt(school_id)));
create policy hostel_staff_read on public.hostel_staff for select to authenticated using ((select private.is_member(school_id)));
create policy hostel_staff_write on public.hostel_staff for all to authenticated using ((select private.is_mgmt(school_id))) with check ((select private.is_mgmt(school_id)));
create policy hostel_rooms_read on public.hostel_rooms for select to authenticated using ((select private.is_member(school_id)));
create policy hostel_rooms_write on public.hostel_rooms for all to authenticated using ((select private.is_mgmt(school_id))) with check ((select private.is_mgmt(school_id)));
-- Bunks: management and the hostel's own staff give them out; staff can see them; a student sees their own.
create policy hostel_allocations_read on public.hostel_allocations for select to authenticated
  using ((select private.is_staff(school_id)) or (select private.is_my_student(student_id)));
create policy hostel_allocations_write on public.hostel_allocations for all to authenticated
  using ((select private.is_mgmt(school_id)) or (select private.looks_after(hostel_id)))
  with check ((select private.is_mgmt(school_id)) or (select private.looks_after(hostel_id)));
-- Roll call and incidents stay between management and the hostel's own staff.
create policy hostel_roll_all on public.hostel_roll for all to authenticated
  using ((select private.is_mgmt(school_id)) or (select private.looks_after(hostel_id)))
  with check ((select private.is_mgmt(school_id)) or (select private.looks_after(hostel_id)));
create policy hostel_incidents_all on public.hostel_incidents for all to authenticated
  using ((select private.is_mgmt(school_id)) or (select private.looks_after(hostel_id)))
  with check ((select private.is_mgmt(school_id)) or (select private.looks_after(hostel_id)));
-- Fee verification and check-in: management and house staff.
create policy hostel_term_status_all on public.hostel_term_status for all to authenticated
  using ((select private.is_mgmt(school_id)) or (select private.has_role(school_id, '{house_staff}')))
  with check ((select private.is_mgmt(school_id)) or (select private.has_role(school_id, '{house_staff}')));
-- Exeats: a student asks for their own, always as Pending; management and the hostel's staff decide.
create policy exeats_read on public.exeats for select to authenticated
  using ((select private.is_mgmt(school_id)) or (select private.looks_after(hostel_id)) or (select private.is_my_student(student_id)));
create policy exeats_ask on public.exeats for insert to authenticated
  with check ((select private.is_my_student(student_id)) and status = 'Pending' and decided_by is null and note is null);
create policy exeats_decide on public.exeats for update to authenticated
  using ((select private.is_mgmt(school_id)) or (select private.looks_after(hostel_id)))
  with check ((select private.is_mgmt(school_id)) or (select private.looks_after(hostel_id)));
-- Messages: management and the hostel's staff send; everyone in the school can read.
create policy hostel_messages_read on public.hostel_messages for select to authenticated using ((select private.is_member(school_id)));
create policy hostel_messages_send on public.hostel_messages for insert to authenticated
  with check ((select private.is_mgmt(school_id)) or (select private.looks_after(hostel_id)));
create policy hostel_messages_delete on public.hostel_messages for delete to authenticated
  using ((select private.is_mgmt(school_id)) or (select private.looks_after(hostel_id)));
