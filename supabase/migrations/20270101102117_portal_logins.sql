-- Who has signed in to the portal, when they last did, and how many times.
-- Nobody reads or writes this table directly: signing in calls note_login(), and a school's management
-- reads its own people's lines through school_logins().
create table public.portal_logins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  last_login timestamptz not null default now(),
  times int not null default 1
);
alter table public.portal_logins enable row level security;
revoke all on public.portal_logins from anon, authenticated;
grant select, insert, update, delete on public.portal_logins to service_role;

-- Counts one sign-in for the person who is signed in.
create function public.note_login() returns void
language sql security definer set search_path = '' as $$
  insert into public.portal_logins (user_id) select (select auth.uid()) where (select auth.uid()) is not null
  on conflict (user_id) do update set last_login = now(), times = public.portal_logins.times + 1;
$$;
revoke all on function public.note_login() from public, anon;
grant execute on function public.note_login() to authenticated;

-- The sign-ins of one school's staff and students, for that school's management only.
create function public.school_logins(p_school uuid) returns table (user_id uuid, last_login timestamptz, times int)
language sql stable security definer set search_path = '' as $$
  select l.user_id, l.last_login, l.times from public.portal_logins l
  where private.is_mgmt(p_school)
    and l.user_id in (
      select s.user_id from public.staff s where s.school_id = p_school and s.user_id is not null
      union select st.user_id from public.students st where st.school_id = p_school and st.user_id is not null
    );
$$;
revoke all on function public.school_logins(uuid) from public, anon;
grant execute on function public.school_logins(uuid) to authenticated, service_role;
