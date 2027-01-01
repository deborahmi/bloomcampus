-- School logos. Unlike passport photos these are public: a school's logo shows on its public page,
-- ID cards and printouts. Only the server writes to the bucket, after checking it is the school admin.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('logos', 'logos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
  end if;
end $$;
