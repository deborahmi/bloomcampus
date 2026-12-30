-- Signed-out visitors get no table access at all. Row-level security already returned them no rows;
-- this removes the table privileges too, for tables that exist now and tables created later.
revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
