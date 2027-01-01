-- Passport photos for staff and students, and the contact details a student may keep up to date themselves.
alter table public.staff add column photo_path text;
alter table public.students add column phone text, add column email text;

-- Photos live in a private bucket. Nobody reads or writes it directly: the server checks who is asking,
-- stores the picture, and hands out a short-lived link when a page needs to show it.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('photos', 'photos', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
  end if;
end $$;
