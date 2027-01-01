-- Newsletters belong to a term.
alter table public.newsletters add column term_id uuid,
  add constraint newsletters_term_fk foreign key (school_id, term_id) references public.terms (school_id, id) on delete set null (term_id);
update public.newsletters n set term_id = (select t.id from public.terms t where t.school_id = n.school_id and n.issue_date between t.starts_on and t.ends_on order by t.starts_on desc limit 1);
update public.newsletters n set term_id = (select t.id from public.terms t where t.school_id = n.school_id and t.is_current limit 1) where term_id is null;
create index newsletters_term_idx on public.newsletters (term_id);

-- Notifications: the bell. A notification is for some roles in one school (or for the platform owner when
-- there is no school), and can be narrowed to named people or to the students of one class.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools (id) on delete cascade,
  roles text[] not null check (cardinality(roles) >= 1),
  user_ids uuid[],
  classroom_id uuid,
  title text not null check (btrim(title) <> ''),
  body text not null default '',
  go text,
  created_at timestamptz not null default now()
);
create index notifications_school_idx on public.notifications (school_id, created_at desc);
create table public.notification_reads (
  notification_id uuid not null references public.notifications (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (notification_id, user_id)
);
create index notification_reads_user_idx on public.notification_reads (user_id);

create function private.sees_notification(p_school uuid, p_roles text[], p_users uuid[], p_classroom uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when p_school is null then private.is_owner()
    else (p_users is null or (select auth.uid()) = any (p_users))
      and exists (
        select 1 from public.memberships m join public.schools s on s.id = m.school_id
        where m.school_id = p_school and m.user_id = (select auth.uid()) and m.status = 'active' and s.status = 'active' and m.role::text = any (p_roles)
          -- A class notification reaches that class's students; staff roles named on it still get it.
          and (p_classroom is null or m.role <> 'student' or exists (
            select 1 from public.students st where st.school_id = p_school and st.user_id = (select auth.uid()) and st.classroom_id = p_classroom and st.status = 'active'))
      )
  end;
$$;

alter table public.notifications enable row level security;
alter table public.notification_reads enable row level security;
revoke all on public.notifications, public.notification_reads from anon, authenticated;
-- Only the server writes notifications, after it has checked the action that caused them.
grant select on public.notifications to authenticated;
grant select, insert, update, delete on public.notifications to service_role;
grant select, insert, delete on public.notification_reads to authenticated, service_role;
create policy notifications_read on public.notifications for select to authenticated
  using ((select private.sees_notification(school_id, roles, user_ids, classroom_id)));
create policy notification_reads_mine on public.notification_reads for select to authenticated using (user_id = (select auth.uid()));
create policy notification_reads_mark on public.notification_reads for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.notifications n where n.id = notification_id));
create policy notification_reads_unmark on public.notification_reads for delete to authenticated using (user_id = (select auth.uid()));

-- Pictures attached to a lesson note (diagrams, worked examples). The files sit in the private photos
-- bucket; only the places are kept here.
alter table public.lesson_notes add column images text[] not null default '{}' check (cardinality(images) <= 6);

-- The owner's website theme: the colour rule for everyone, and event themes (Christmas, Independence Day…).
alter table public.platform_settings add column theme jsonb not null default '{}'::jsonb;
