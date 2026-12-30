-- One round trip instead of three when a page opens: the school, the signed-in person's roles there, and whether they are the owner.
-- It runs as the signed-in person, so a school they do not belong to still comes back empty.
create function public.school_context(p_slug text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'school', to_jsonb(s),
    'roles', coalesce((select jsonb_agg(m.role) from public.memberships m where m.school_id = s.id and m.user_id = (select auth.uid()) and m.status = 'active'), '[]'::jsonb),
    'owner', private.is_owner())
  from (select id, name, slug, plan, status, levels, boarding_mode, group_id, branch_name from public.schools where slug = p_slug) s;
$$;
revoke all on function public.school_context(text) from public, anon;
grant execute on function public.school_context(text) to authenticated;
