-- A suspended or pending school is locked: its people get no access until the owner makes it active again.
create or replace function private.has_role(p_school uuid, p_roles public.member_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and (
    exists (
      select 1 from public.memberships m join public.schools s on s.id = m.school_id
      where m.school_id = p_school and m.user_id = (select auth.uid())
        and m.status = 'active' and m.role = any (p_roles) and s.status = 'active'
    )
    or exists (select 1 from private.platform_owners o where o.user_id = (select auth.uid()))
  );
$$;

-- A school has one principal at most (it may have many vice principals).
create unique index memberships_one_principal on public.memberships (school_id) where role = 'principal' and status = 'active';
