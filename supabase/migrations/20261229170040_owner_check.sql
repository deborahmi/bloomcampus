-- Lets the app ask "is the signed-in person a Bloom Campus owner?" The real check stays in the private schema.
create function public.is_platform_owner() returns boolean
language sql stable security invoker set search_path = '' as $$ select private.is_owner(); $$;
revoke all on function public.is_platform_owner() from public, anon;
grant execute on function public.is_platform_owner() to authenticated;

-- The server (secret key, never sent to browsers) creates schools and accounts for the owner and school admins.
grant select, insert, update, delete on all tables in schema public to service_role;
