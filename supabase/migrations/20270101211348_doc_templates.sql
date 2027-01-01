-- A school's own letters and documents. The standard ones (admission letter, appointment letter and so on)
-- live in the app; a row here with that "key" is the school's edited wording, and a row with no key is a
-- document the school wrote itself. The body is plain text with {{tags}}, never HTML.
create table public.doc_templates (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  key text check (key in ('admission', 'conduct', 'appointment', 'conditions')),
  title text not null check (btrim(title) <> ''),
  audience text not null check (audience in ('staff', 'student')),
  body text not null default '',
  updated_at timestamptz not null default now(),
  unique (school_id, key)
);
create index doc_templates_school_idx on public.doc_templates (school_id);
alter table public.doc_templates enable row level security;
revoke all on public.doc_templates from anon, authenticated;
grant select, insert, update, delete on public.doc_templates to authenticated, service_role;
create policy doc_templates_read on public.doc_templates for select to authenticated using ((select private.is_mgmt(school_id)));
create policy doc_templates_insert on public.doc_templates for insert to authenticated with check ((select private.is_mgmt(school_id)));
create policy doc_templates_update on public.doc_templates for update to authenticated using ((select private.is_mgmt(school_id))) with check ((select private.is_mgmt(school_id)));
create policy doc_templates_delete on public.doc_templates for delete to authenticated using ((select private.is_mgmt(school_id)));
